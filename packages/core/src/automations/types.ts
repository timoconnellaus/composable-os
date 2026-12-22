// Shared automation types (ADR 0028, ADR 0130): post-commit events, the queue message union,
// trigger sources, the automation host (cos-runner RPC), run statuses and step records.
//
// Data flow:
//   the change's batch ─► EventSink.statements: one `automation-event` job per message, and the
//   NOTIFY that wakes the worker (stage 68 step 8) ─► the worker's job kind ─►
//   TriggerSource.match(message) per kind ─► rails (depth, cycle, debounce, rate, kill switch,
//   fan-out budget) ─► run row + an AutomationWorkflow instance on the workflow engine
//   (id = workflowInstanceId(...)) ─► each step.do in the sandbox via the executor.
//
// Stage 6b adds the `integration` message kind (webhooks, sync events) and its TriggerSource; the
// consumer dispatches by `kind`, so nothing else changes.
import type { CrmDb } from "@composable-os/db";
import type { AutomationManifest, AutomationTestStep, RecordEventType } from "@composable-os/sdk";
import type { Compilable, CompiledQuery } from "kysely";
import type { FieldDiff } from "../diff.ts";
import type { Actor, Origin, OutsideActor } from "../principals.ts";

/** Automation-caused changes may trigger further automations up to this depth (ADR 0028). */
export const MAX_CASCADE_DEPTH = 3;
/** At most this many runs start from one root event (an import, a cascade), cost audit U3. */
export const FAN_OUT_BUDGET = 500;
/** Record changes per event message: one operation's changes are chunked, never one per record. */
export const EVENT_CHANGES_PER_MESSAGE = 100;
/** One event message (one job's payload) is kept under this many bytes. */
export const QUEUE_MESSAGE_MAX_BYTES = 120_000;
/** Instances created per createBatch call. */
export const WORKFLOW_BATCH_MAX = 100;

/** Settings keys (core_settings, JSON values), seeded by migration 0130. */
export const AUTOMATION_SETTINGS = {
  /** boolean. Human admins only (automation.killSwitch). Pauses every automation at once. */
  killSwitch: "automations_kill_switch",
  /** IANA timezone schedules and date-relative triggers are evaluated in. Default "UTC". */
  timezone: "automation_timezone",
  /** Seconds within which `updated` events for one record coalesce. Default 30. */
  debounceSeconds: "automation_debounce_seconds",
} as const;

/** Host maxima for per-automation rails (an automation's own `rails` can only be stricter). */
export const DEFAULT_RAILS = {
  maxRunsPerMinute: 60,
  maxWritesPerHour: 500,
  debounceSeconds: 30,
} as const;

// ---------------------------------------------------------------------------------------------
// Origin tags carried by every event (cost audit stage-5 notes)

/**
 * Who caused an event and how deep in a cascade it is. Set by the pipeline from the invocation:
 * an automation run's writes carry its automation id, run id and depth; everything else is depth
 * 0. `chain` lists `<automationId>:<object>:<recordId>` for each run in the cascade so far
 * (cycle detection: an automation never retriggers itself on the same record in one cascade).
 */
export interface EventOrigin {
  /** `customer` and `public`: the change was made by a call from outside the org (ADR 0402). */
  actor: Actor | OutsideActor;
  /** The staff user; the customer account for actor `customer`; '' for actor `public`. */
  userId: string;
  surface: Origin["surface"];
  operation: string;
  /** The audit id of the root operation of the cascade. */
  rootEventId: string;
  depth: number;
  chain: string[];
  automationId?: string;
  runId?: string;
  sessionId?: string;
  /** The operation touched more records than the bulk threshold (imports, *Many, backfills). */
  bulk: boolean;
  /** Written by the import door (`record.import`): starts no automation, sends no message. */
  imported?: true;
}

/**
 * Cascade context an automation run passes on its writes. It travels in `Origin` (the fields
 * below are added to originSchema) so the pipeline can tag the events those writes emit.
 */
export interface CascadeOrigin {
  automationId: string;
  runId: string;
  depth: number;
  chain: string[];
  rootEventId: string;
}

// ---------------------------------------------------------------------------------------------
// Queue messages

export interface RecordEventChange {
  object: string;
  id: string;
  action: RecordEventType;
  /** Updates: changed fields only, before → after (values capped to keep messages small). */
  diff?: FieldDiff;
  /** The journey signals this change was (ADR 0802), each with its Person: `signal` triggers. */
  signals?: { id: string; person: string }[];
}

/** One operation's committed record changes (a chunk of them, for bulk operations). */
export interface RecordEventMessage {
  v: 1;
  kind: "record";
  /** `<auditId>:<chunk>`: stable across redelivery, the base of run idempotency keys. */
  id: string;
  at: string;
  origin: EventOrigin;
  changes: RecordEventChange[];
}

/** A pending action was decided (approved, rejected, failed on apply, or expired). */
export interface ApprovalDecidedMessage {
  v: 1;
  kind: "approval";
  /** `<actionId>:<decision>` */
  id: string;
  at: string;
  actionId: string;
  changeSetId: string;
  operation: string;
  decision: "approved" | "rejected" | "failed" | "expired";
  decidedBy: string | null;
  records: { object: string; id: string }[];
  /** The origin the action was queued with: `runId` set when an automation run is waiting on it. */
  actionOrigin: Origin;
  origin: EventOrigin;
}

/**
 * Stage 6b: inbound webhooks and sync events. Stage 6a stores them in `core_integration_event`
 * (migration 0110: source webhook | sync, connection_id, type, payload; read through
 * core_integration_event_unconsumed_idx, then `consumed_at` is set). 6b turns each unconsumed row
 * into this message (id = the row id) and hands it to the same dispatcher the queue consumer
 * uses, with a TriggerSource for kind `integration`. Declared here so dispatch is exhaustive; no
 * source handles it in stage 5.
 */
export interface IntegrationEventMessage {
  v: 1;
  kind: "integration";
  id: string;
  at: string;
  /** e.g. `webhook`, `sync`. */
  source: string;
  /** Connection / gatekeeper id. */
  connectionId: string;
  eventType: string;
  payload: unknown;
  origin: EventOrigin;
}

export type AutomationQueueMessage =
  | RecordEventMessage
  | ApprovalDecidedMessage
  | IntegrationEventMessage;

/**
 * Where a change's automation events go (stage 68 step 8): jobs of kind `automation-event` in the
 * client's queue, inserted in the change's own batch, so an event exists if and only if its change
 * committed. Absent, no events are emitted (tests and scripts that do not want them).
 */
export interface EventSink {
  /** The statements that enqueue `messages`, one job each, for the caller's own batch. */
  statements(
    db: CrmDb,
    messages: readonly AutomationQueueMessage[],
    now: string,
  ): (Compilable | CompiledQuery)[];
  /** Told once the batch holding those statements committed (a test's sink keeps them). */
  committed?(messages: readonly AutomationQueueMessage[]): void;
  /**
   * The statements that tell the client's live sockets a commit changed `topics` (stage 74, ADR
   * 1310 decision 37): a `NOTIFY` each, in the same batch, so nothing is heard of a write that
   * rolled back. Absent, a commit announces nothing (tests and scripts).
   */
  announce?(topics: readonly string[]): (Compilable | CompiledQuery)[];
}

// ---------------------------------------------------------------------------------------------
// Trigger sources

/** An enabled automation as the consumer matches it (a core_automations row, parsed). */
export interface AutomationDefinition {
  /** `<extensionId>.<key>` */
  id: string;
  extensionId: string;
  key: string;
  commit: string | null;
  spec: AutomationManifest;
  /** A personal routine's owner (ADR 0343): its conditions and "me" are theirs. */
  ownerUserId?: string;
}

/** One run a source wants started. */
export interface RunCandidate {
  automation: AutomationDefinition;
  /** Idempotency key: the Workflow instance id is derived from it (workflowInstanceId). */
  idempotencyKey: string;
  /** The trigger record, when there is one. */
  record?: { object: string; id: string };
  change?: { action: RecordEventType; diff: FieldDiff };
  approval?: {
    actionId: string;
    operation: string;
    decision: "approved" | "rejected";
    records: { object: string; id: string }[];
  };
  period?: string;
  /** webhook / syncEvent triggers: the integration event (`AutomationEvent.integration`). */
  integration?: {
    eventId: string;
    source: "webhook" | "sync";
    type: string;
    connectionId: string | null;
    payload: unknown;
  };
  /** signal triggers: which signal, and the record that made it (`AutomationEvent.signal`). */
  signal?: { id: string; record: { object: string; id: string } };
  /** Delay before the run starts (debounce), seconds. */
  delaySeconds?: number;
}

/**
 * Turns one queue message into run candidates. One source per message kind; stage 6b registers
 * `integration` (trigger types `webhook` and `syncEvent`). Matching is pure over the message and
 * the enabled automations; conditions and rails are applied by the consumer afterwards.
 */
export interface TriggerSource<M extends AutomationQueueMessage = AutomationQueueMessage> {
  kind: M["kind"];
  /** Trigger types this source fires (e.g. `record`, `fieldChanged`). */
  triggerTypes: readonly string[];
  match(message: M, automations: readonly AutomationDefinition[]): RunCandidate[];
}

// ---------------------------------------------------------------------------------------------
// Runs

export const RUN_STATUSES = [
  /** Row written, Workflow not yet running. */
  "queued",
  "running",
  /** In a step.sleep or step.waitForEvent. */
  "waiting",
  /** Paused on a pending action (review) until a person decides. */
  "review",
  "completed",
  "failed",
  /** Stopped: rejected (onRejected stop), cancelled by a person, or the kill switch. */
  "cancelled",
  /** Its pending action expired. */
  "expired",
  /** Not started: a rail dropped it (depth, cycle, budget, rate, paused, kill switch). */
  "skipped",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const TERMINAL_RUN_STATUSES: readonly RunStatus[] = [
  "completed",
  "failed",
  "cancelled",
  "expired",
  "skipped",
];

export interface RunOperationRecord {
  operation: string;
  ok: boolean;
  /** auto | review | deny (test mode: what the gate would decide). */
  gate?: string;
  code?: string;
  pendingActionId?: string;
  /** Records it created / changed, when known. */
  records?: { object: string; id: string; action: string }[];
  /** Flagged when a write was not declared in the step's intents (still gated). */
  undeclared?: boolean;
  /**
   * Test mode: the call was not run, because a test cannot simulate it (an extension tool that
   * may write, or a call that reaches another runtime): it would run for real. The step got a
   * placeholder (`{ $notRunInTestMode: true, operation, note }`) instead of its output.
   */
  notRun?: string;
  ms: number;
}

/** One step in core_automation_runs.steps (JSON array, in order). */
export interface RunStepRecord {
  name: string;
  kind: "do" | "sleep" | "waitForEvent";
  status: "running" | "completed" | "failed" | "waiting" | "review" | "skipped";
  startedAt: string;
  ms?: number;
  attempts?: number;
  operations: RunOperationRecord[];
  logs: { level: string; message: string; at: string }[];
  /** sleep / waitForEvent: when it resumes. */
  until?: string;
  pendingActionIds?: string[];
  error?: { code: string; message: string };
}

/** A notification a test run would send. */
export interface TestNotification {
  to: string[];
  toNames: string[];
  type: string;
  title: string;
}

/** What `automation.test` reports (test mode, ADR 0028: nothing is written). */
export interface AutomationTestReport {
  automationId: string;
  record: { object: string; id: string; title: string | null } | null;
  /** Did the trigger and conditions match this record? */
  matched: boolean;
  matchReason: string;
  /**
   * approvalDecided: the sample decision test mode passed as `event.approval` (there is no real
   * one), from a recent pending action or made up. `label` says so in the report.
   */
  sample?: {
    kind: "approval";
    source: "recent" | "synthetic";
    label: string;
    approval: { actionId: string; operation: string; decision: "approved" | "rejected" };
  };
  steps: (AutomationTestStep & { operations: RunOperationRecord[]; logs: string[] })[];
  /** Records it would create / change (simulated: provisional ids); `for`: a task's assignee. */
  writes: { object: string; id: string; action: string; title: string | null; for?: string }[];
  notifications: TestNotification[];
  /** Operations that would need approval under the current policy. */
  approvals: { operation: string; reason: string; bulkSize: number }[];
  /** Calls test mode did not run, each with why: they would run for real (RunOperationRecord). */
  notRun?: { operation: string; note: string }[];
  policyPreset: string;
  ok: boolean;
  error?: { code: string; message: string };
  /**
   * Whether the report was stored as a test run (the automation page's latest test). False for a
   * draft: a proposed automation has no automation page yet (ADR 0133, stage 7b).
   */
  stored: boolean;
  /** Set when a proposed (not yet installed) automation was tested at its proposed commit. */
  draft?: AutomationDraftTarget;
}

/** A proposed automation: entry `key` of extension `extensionId`'s manifest at `commit`. */
export interface AutomationDraftTarget {
  extensionId: string;
  commit: string;
  key: string;
}

/**
 * Draft test failures that are a wrong target rather than a test result: `unknown_automation`
 * (the proposed manifest declares no automation `key`) and `evaluate_failed` (the commit does not
 * evaluate). The report then has `ok: false`, no steps and this code; automation.test throws.
 */
export const DRAFT_TARGET_ERRORS: readonly string[] = ["unknown_automation", "evaluate_failed"];

// ---------------------------------------------------------------------------------------------
// The automation host: cos-runner RPC used by automation.* operations (and the UI through them)

/** What to test: an installed automation, or a proposed one (`draft`). */
export type AutomationTestInput = (
  | { automationId: string; draft?: undefined }
  | { draft: AutomationDraftTarget; automationId?: undefined }
) & {
  record?: { object: string; id: string };
  userId: string;
};

export interface StartRunInput {
  automationId: string;
  trigger: "manual";
  userId: string;
  recordIds: string[];
  object: string;
}

export interface AutomationHost {
  /**
   * Test mode: a dry run of `automationId` (installed) or `draft` (a proposed automation at its
   * proposed commit) on a record through the simulation overlay.
   */
  testAutomation(input: AutomationTestInput): Promise<AutomationTestReport>;
  /** Manual trigger: starts one run per record (rails apply). Returns the run ids. */
  /** `deferredRunIds`: runs over the rate rail, recorded and started on a later tick (ADR 0573). */
  startManualRun(
    input: StartRunInput,
  ): Promise<{ runIds: string[]; skipped: number; deferredRunIds?: string[] }>;
  /** Restarts a failed run from its failed step (Workflow restart). */
  /** `deferred`: the retry waits its turn over the rate rail (ADR 0573), its journal kept. */
  retryRun(runId: string): Promise<{ runId: string; deferred?: boolean }>;
  /** Starts a new run with the same trigger against current data. */
  replayRun(runId: string): Promise<{ runId: string; deferred?: boolean }>;
  /** Cancels a running or waiting run (terminates its Workflow). */
  cancelRun(runId: string): Promise<{ runId: string }>;
}

/**
 * A `routine-delivery` job's payload (ADR 0343; stage 68 step 8): a routine's message to deliver
 * into its owner's assistant thread, ids only (the handler reads the rest).
 */
export interface RoutineDeliveryMessage {
  v: 1;
  routineId: string;
  runId: string;
  userId: string;
}

/** Workflow instance ids: at most 100 chars of [a-zA-Z0-9_-] (Workflows docs). */
export async function workflowInstanceId(automationId: string, key: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${automationId}\n${key}`),
  );
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `run-${hex.slice(0, 48)}`;
}
