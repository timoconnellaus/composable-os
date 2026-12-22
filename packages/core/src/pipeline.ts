// The invocation pipeline (ADR 0016, ADR 0011, ADR 0017, ADR 0018, ADR 0022):
//
//   audience → validate input → actor + role (+ token scope) check → gate → handler → timeline → audit
//
// The handler's queued writes, the timeline activities and the audit rows commit together in one
// batch (one transaction). Refusals (role, actor, gate) and failures are audited separately.
// A gate `review` dry-runs the handler and queues a pending action instead (approvals/queue.ts);
// reads by an MCP session see its pending actions applied (approvals/simulation.ts).

import { type CrmDb, databaseOf, jsonColumn, type ReviewSource } from "@composable-os/db";
import { ruleCode } from "@composable-os/db/errors";
import { checkGrant } from "@composable-os/sdk";
import { type Compilable, type CompiledQuery, sql } from "kysely";
import type { AddressLookup } from "./addresses/lookup.ts";
import { ADJUDICATOR_PRINCIPAL } from "./adjudicator/review.ts";
import type { AiEnv } from "./ai/client.ts";
import { embeddingQueueStatement, SELF_ENQUEUEING } from "./ai/embedding.ts";
import type { VectorStore } from "./ai/vectors.ts";
import { matchesPreviewValue } from "./approvals/caps.ts";
import {
  dryRunHosts,
  isDryRunRefusal,
  notRunPlaceholder,
  readOnlyCrm,
  runsInDryRun,
} from "./approvals/dry-run.ts";
import { type DryRunResult, prepareQueuedAction } from "./approvals/queue.ts";
import {
  isSimulatedRead,
  LayeredOverlay,
  loadSessionOverlay,
  type Overlay,
  overlayRead,
  simulatedTitle,
} from "./approvals/simulation.ts";
import { isAssignmentConflict } from "./assignment/index.ts";
import type { AgentJobHost } from "./assistant/agent-jobs.ts";
import { type GrantGuard, outsideSession } from "./assistant/grants.ts";
import type { AssistantThreadStore } from "./assistant/threads.ts";
import { allowsAudience, isOpenOutside, OUTSIDE_RISK_CLASSES } from "./audiences.ts";
import { eventOriginOf, isBulkOperation, recordEventMessages } from "./automations/events.ts";
import { createTestSimulation, type TestSimulation } from "./automations/simulate.ts";
import type { AutomationHost, AutomationQueueMessage, EventSink } from "./automations/types.ts";
import type { BuildPreview } from "./build/copy.ts";
import { isBuildOperation } from "./build/tools.ts";
import { checkCarriedClock } from "./carried-clock.ts";
import { clientState, inDatabaseScope } from "./client-scope.ts";
import { contentGenerationWrites } from "./content/cache.ts";
import { loadCustomerSignIn } from "./customers/accounts.ts";
import { checkOutsideRateLimit } from "./customers/limits.ts";
import type { WidgetCache } from "./dashboards/cache.ts";
import { type DeviceCall, resolveDeviceCall } from "./devices/caller.ts";
import type { DeskHost } from "./devices/devices.ts";
import { diffRecords, type FieldDiff } from "./diff.ts";
import {
  type AllowanceRefusalDetails,
  allowanceMessage,
  ConflictError,
  ForbiddenError,
  GateDeniedError,
  NeedsOwnApprovalError,
  OperationError,
  type PendingApproval,
  PendingApprovalError,
  RunsOnApprovalError,
  toOperationError,
  UnknownOperationError,
  ValidationError,
} from "./errors.ts";
import type { ExtensionHost } from "./extensions/host.ts";
import { refreshSchemaRegistry } from "./extensions/schema.ts";
import { loadOpenTool } from "./extensions/tools.ts";
import { getObject, isCoreObject } from "./fields/index.ts";
import {
  evaluateGate,
  evaluateOutsideGate,
  type GateDecision,
  type GateFloor,
  type GateResult,
} from "./gate.ts";
import { guessCounter, tellAdmins } from "./guesses.ts";
import { findProvisionalIds, newId } from "./ids.ts";
import type { IntakeRuntime } from "./intake/runtime.ts";
import type { BlobStore, IntegrationRuntime } from "./integrations/runtime.ts";
import type { HostMail } from "./invites.ts";
import { tallyStatements } from "./journeys/measures.ts";
import { signalStatements } from "./journeys/signals.ts";
import type { Judge } from "./judge/types.ts";
import { type LiveRead, liveCallerOf, liveHandle } from "./live/read.ts";
import { commitTopics, isLiveTopic } from "./live/topics.ts";
import { errorForLog } from "./log.ts";
import type { ModelRunner } from "./models.ts";
import { notifyStatements } from "./notifications/send.ts";
import {
  type AnyOperation,
  type ApplyingApproval,
  type AssistantTurn,
  afterCommit,
  type ExtensionCaller,
  type FollowerBudget,
  type HandlerContext,
  isAfterCommit,
  isHostTool,
  type MediaUpload,
  type NestedInvocation,
  type OperationOutput,
  personsTool,
  type RecordChange,
  runAfterCommit,
  type SystemActivityInput,
} from "./operation.ts";
import type { VoiceRuntime } from "./operations/voice.ts";
import { holdRoleLooksAfter, type LooksAfterLimit } from "./pack-role-looks-after.ts";
import { holdRoleMine, type MineLimit } from "./pack-role-mine.ts";
import { holdRoleToday, type TodayLimits } from "./pack-role-today.ts";
import { holdRoleWrites, type WritesLimit } from "./pack-role-writes.ts";
import {
  type HeldPackRole,
  loadStaffRights,
  roleLimitsFor,
  roleLooksAfterFor,
  roleMineFor,
  roleWritesFor,
  type StaffRights,
  staffMayCall,
  staffRightsReach,
} from "./pack-roles.ts";
import type { PersonCodeKeys } from "./people-codes/keys.ts";
import {
  ACTORS,
  type ActingUser,
  type Actor,
  type DeviceCaller,
  type DevicePrincipal,
  type Origin,
  type OutsideActor,
  type OutsidePrincipal,
  originSchema,
  type Permission,
  staffPrincipal,
} from "./principals.ts";
import { BUILD_OFF_MESSAGE, productHasBuild } from "./product.ts";
import {
  addressBinding,
  addressCountKey,
  type ClientAddress,
  checkPublicLimit,
  countHit,
  guestHandle,
  type LimitedCaller,
  PUBLIC_LIMIT_DOWN_NOTICE,
  type PublicLimitBindings,
  publicLimitOf,
  UNKNOWN_ADDRESS,
} from "./public-limits.ts";
import type { RateLimitBinding } from "./rate-limit.ts";
import type { MediaStore } from "./records/media.ts";
import { touchesPersonApproves } from "./records/person-approves.ts";
import { ALWAYS_REVIEWED_PUBLISHERS } from "./records/publish.ts";
import { restrictedInputKeys } from "./records/restricted.ts";
import { resolveInputFilter } from "./relative.ts";
import { type MarkedChange, markStatements, type Standing } from "./routine-mail/marks.ts";
import { loadApprovalPolicy } from "./settings.ts";
import type { UpdaterRuntime } from "./updates.ts";
import { SYSTEM_USER } from "./users.ts";
import { orgReader } from "./visibility/index.ts";
import { recordAccess } from "./visibility/records.ts";
import {
  assertVisibleWrites,
  createVisible,
  deleteVisible,
  type SeamWriter,
  updateVisible,
} from "./visibility/writes.ts";

/** What a call made while an approved action is applied checks against, and reports to. */
export interface AppliedPreview {
  preview: ApplyingApproval["preview"];
  report(changes: readonly RecordChange[]): void;
}

/** Everything an adapter supplies for one call. */
export interface InvocationContext {
  /** Never set on a staff call: a customer's or the public's call is an OutsideInvocationContext. */
  principal?: undefined;
  actor: Actor;
  /** The CRM user the call acts for (see resolveActingUser). */
  user: ActingUser;
  origin: Origin;
  db: CrmDb;
  /** The deploy-time floor, parsed from env APPROVAL_FLOOR by the adapter (parseFloor). */
  floor?: GateFloor;
  /** Clock override for tests. */
  clock?: () => Date;
  /**
   * A carried clock (ADR 1060): set by the host only, from a `demo.step`'s nested call or a tool
   * run's caller marks; never from a request. Checked on every call (carried-clock.ts).
   */
  carriedAt?: string | undefined;
  /**
   * The desk origin's address (ADR 0753), without its secret: set by the host on a tool run's
   * calls (from its caller's `desk`). Read from `desk` when that is given.
   */
  deskOrigin?: string | undefined;
  /**
   * Set by platform code only (the minute cron's timed moves, ADR 0841): the records state
   * cascades may still move, shared by every call made with it. Absent: each call has its own,
   * FOLLOWERS_MAX.
   */
  followerBudget?: FollowerBudget | undefined;
  /**
   * What the caller's credential allows (an MCP token's scopes, ADR 0021). The call needs its
   * permission in both the user's role and this list. Omitted means the role alone decides.
   */
  grantedPermissions?: readonly Permission[] | undefined;
  /** Why the caller wants this change. Stored on the pending action when it is queued. */
  reason?: string | undefined;
  /**
   * Set by platform code only (a tool run, for the staff account that started it, ADR 0553): the
   * caller's pack role limit to today, held on this call as on the account's own.
   */
  roleToday?: TodayLimits | undefined;
  /**
   * Set by platform code only, with `roleToday` (a tool run): the moment of the call that took the
   * limit, whose local day the limit holds to. A run's calls stay on the day the run was started
   * on, whatever the clock reads by then (issue #290).
   */
  roleTodayAt?: string | undefined;
  /**
   * Set by platform code only (a tool run, for the staff account that started it, ADR 0889): the
   * caller's pack role limit to the People they look after, held on this call as on the account's.
   */
  roleLooksAfter?: LooksAfterLimit | undefined;
  /**
   * Set by platform code only (a tool run, for the staff account that started it, ADR 0755): the
   * caller's pack role reach through the records that name it, held on this call as on the
   * account's own.
   */
  roleMine?: MineLimit | undefined;
  /**
   * Set by platform code only (a tool run, for the staff account that started it, ADR 1001): the
   * caller's pack role writes, held on this call as on the account's own.
   */
  roleWrites?: WritesLimit | undefined;
  /**
   * Set by platform code only (a tool run, ADR 0590): who stands behind what the tool writes, from
   * the verified caller that started it (a person, a customer, an AI). Absent: the host.
   */
  markStanding?: Standing | undefined;
  /**
   * Set by platform code only (a tool a person ran, ADR 0590): the normal forms of the values the
   * person gave it. What the run writes stands as the host's, except a value equal to one of these.
   */
  markGiven?: ReadonlySet<string> | undefined;
  /** Days before a pending action expires (env APPROVAL_EXPIRY_DAYS). Default 7. */
  approvalExpiryDays?: number | undefined;
  /** Set when this call applies an approved pending action. */
  approval?: ApplyingApproval | undefined;
  /** Looks up other operations by name, for approvals that re-run queued actions. */
  resolveOperation?: ((name: string) => AnyOperation | undefined) | undefined;
  /** The extension runtime (extension.* and x.* operations need it). */
  extensionHost?: ExtensionHost;
  /** The integration host (connection.*, integration.*, outbound approvals). */
  integrations?: IntegrationRuntime;
  /** Blob storage (R2) for email bodies. */
  blobs?: BlobStore;
  /** Where media originals are kept (R2, stage 28, ADR 0444). */
  media?: MediaStore;
  /**
   * The bytes of a file a person uploaded, for `media.upload`: set by the upload route from the
   * request's body, never from an operation's input. Not passed to nested calls.
   */
  upload?: MediaUpload;
  /** Actor `extension` only: the calling extension and its declared permissions (ADR 0025). */
  extension?: ExtensionCaller;
  /** Model roles (ADR 0009); absent when the deployment has no AI binding. */
  models?: ModelRunner;
  /**
   * The judge (ADR 0230), built by `judgeFor`. Absent, or off without a key: every placement
   * behaves as it did before stage 11. Nested invocations inherit it.
   */
  judge?: Judge;
  /**
   * The person's own words in this conversation, passed by code (the assistant's Durable Object
   * takes them from the person's turns), never by a model. `authoring.intent` checks an
   * automation against them. Not inherited by nested invocations.
   */
  personsWords?: string | undefined;
  /** The chat turn the call is part of (ADR 0342). Passed by code. Not inherited when nested. */
  assistantTurn?: AssistantTurn | undefined;
  /** Widget result cache (ADR 0057); absent means the Workers Cache API. */
  widgetCache?: WidgetCache;
  /** The self-updater (ADR 0164): GitHub Releases and the Cloudflare API. */
  updater?: UpdaterRuntime;
  /**
   * Where committed record changes go as automation events (ADR 0130): cos-app and cos-runner
   * pass a Queue producer. Absent: no events (tests, scripts). Nested invocations inherit it.
   */
  events?: EventSink;
  /** cos-runner's automation host (automation.test, run, retry, replay, cancel). */
  automationHost?: AutomationHost;
  /**
   * The builder's preview copy (stage 87 step 2, ADR 1091): the host's, for the build.*
   * operations. Absent: the draft is checked by its dry run alone. Nested invocations inherit it.
   */
  buildPreview?: BuildPreview;
  /** The assistant threads (cos-app): thread.* operations and erase reach them (ADR 0340). */
  assistantThreads?: AssistantThreadStore;
  /** Speech providers (ADR 0349). Absent: voice is off. */
  voice?: VoiceRuntime;
  /** The agents' Durable Objects (ADR 0344). Nested invocations inherit it. */
  agentJobs?: AgentJobHost;
  /** The host's own mail for staff (ADR 0455). Not inherited when nested. */
  hostMail?: HostMail;
  /**
   * Desk signing and enrolled devices (ADRs 0649 and 0780): the env secret and the desk origin.
   * A staff call never carries a desk request. Not inherited when nested.
   */
  desk?: DeskHost;
  /**
   * The keys of people's check-in codes and PINs (stage 51, ADR 0783), derived from the host's
   * auth secret by the adapter. Absent: codes, cards and PINs are refused. Nested calls inherit it.
   */
  personCodes?: PersonCodeKeys;
  /**
   * Never set on a staff call (staff codes are not counted, ADR 0940); here only so the dry run's
   * classing of every runtime is tested.
   */
  guesses?: import("./guesses.ts").Guesses;
  /**
   * The public-write door's runtime (stage 29, ADR 0722). A staff call skips the spam check, so
   * nothing uses it there; a dry run refuses it as any runtime.
   */
  intake?: IntakeRuntime;
  /**
   * The host's address lookup (ADR 1690), built by the adapter from an env-only key: given only to
   * the `address.*` operations' handlers. Absent: every address is typed by hand.
   */
  addresses?: AddressLookup;
  /**
   * Set on an agent's calls (ADR 0344): what its grant allows, checked on every call. Passed by the
   * AgentJob object, never by a model. Not inherited when nested, which is why operations that run
   * others can never be granted (grants.ts).
   */
  grantGuard?: GrantGuard | undefined;
  /**
   * Set by the pipeline on a call an approved action's handler makes (never by an adapter): the
   * preview the reviewer approved, which this call's changes are checked against before it
   * commits, and where it reports what it committed (ADR 0022 amendment, 2026-11-22).
   */
  applying?: AppliedPreview;
  /**
   * Test mode (ADR 0133): the call is simulated against this in-memory overlay. The gate is
   * evaluated and recorded, writes are dry-run, nothing is written and no events are sent.
   */
  simulate?: TestSimulation;
  /** Record embeddings (`core_vectors`, ADR 0154, stage 71); absent: semantic search is off. */
  vectors?: VectorStore;
  /**
   * Set where the automation events consumer embeds committed changes (cos-runner with real
   * models, ADR 0154 amendment): with `events`, the pipeline then writes no embedding queue
   * row, so every write is embedded exactly once, from its event.
   */
  embedViaEvents?: boolean;
  /** The Worker's AI environment, for provider readiness in Settings → AI. */
  aiEnv?: AiEnv;
  /**
   * Called after a successful commit (ADR 0154): the post-commit hook. cos-app uses it to drain
   * the embedding queue in the background when the call queued anything (only without an event
   * sink, and for operations that queue themselves: erase, sync).
   */
  onCommitted?: (event: CommitEvent) => void;
  /**
   * A live read's collector (stage 83, ADR 1030), given by an adapter that answers with a ticket
   * (the HTTP surface): the pipeline fills in what the read named and who made it. Not inherited
   * when nested.
   */
  live?: LiveRead;
  /**
   * Called after a gate `review` committed a pending action (ADR 0204), with this context. cos-app
   * runs the policy adjudicator on it in the background (`waitUntil`): never awaited, so the
   * caller gets `pending_approval` exactly as before. Not called in test mode.
   */
  onQueued?: (event: QueuedEvent, ctx: InvocationContext) => void;
  /** Statements the adapter commits in the call's own batch (the HTTP surface's keys, ADR 0416). */
  inBatch?: InBatch | undefined;
}

/** How a write is about to commit: applied, or queued for review (staff only). */
export type BatchOutcome =
  | { kind: "applied"; output: unknown; deferred: boolean }
  | { kind: "queued"; pending: PendingApproval };

/**
 * An adapter's statements for the batch that commits a call (ADR 0416): they commit with its
 * writes or not at all, and one that fails aborts them. Called once per batch, never for a read,
 * and not inherited by nested invocations.
 */
export type InBatch = (outcome: BatchOutcome) => (Compilable | CompiledQuery)[];

/** A pending action the pipeline just queued, for the post-queue hook. */
export interface QueuedEvent {
  actionId: string;
  changeSetId: string;
  operation: string;
  reviewSource: ReviewSource;
}

/** What a committed call changed, for post-commit hooks. */
export interface CommitEvent {
  operation: string;
  changes: { object: string; id: string; action: string }[];
  /** The batch queued records in core_embedding_queue for (re-)embedding. */
  embeddingsQueued: boolean;
  /**
   * The live topics it changed (stage 83, ADR 1030): its records' declared live fields before
   * and after, and those it relayed (a screen's showing). Its batch sent a notice for each (stage
   * 74). Empty in test mode.
   */
  topics: string[];
}

/** A commit's live topics: its own changes' and the relayed ones, none in test mode. */
function announcedTopics(
  changes: readonly RecordChange[],
  relayed: readonly string[],
  simulated: boolean,
): string[] {
  if (simulated) return [];
  return [...new Set([...commitTopics(changes), ...relayed.filter(isLiveTopic)])];
}

/** The installed extension whose principal is `userId`, with its declared permissions. */
async function loadExtensionCaller(db: CrmDb, userId: string): Promise<ExtensionCaller | null> {
  const row = await db.query
    .selectFrom("core_extensions")
    .select(["id", "manifest", "status"])
    .where("user_id", "=", userId)
    .executeTakeFirst();
  if (row?.status !== "active") return null;
  const manifest = jsonColumn<{ permissions: ExtensionCaller["permissions"] }>(row.manifest);
  return { id: row.id, permissions: manifest.permissions };
}

/** What an account with a pack role is told when the role does not allow a call. */
function packRoleRefusal(role: HeldPackRole, op: AnyOperation): ForbiddenError {
  return new ForbiddenError(`The ${role.label} role cannot ${op.name}`, {
    packRole: role.name,
    ...(op.packPermissions ? { permission: op.packPermissions.join(" or ") } : {}),
  });
}

/** The object an operation reads or writes, for extension permission checks. */
export function operationObject(op: AnyOperation, input: unknown): string | null {
  // state.resolve reads one object's record as the write would (ADR 0507): granted by object.
  // party.* is about the record it names (ADR 1141): granted by its object, as record.* is.
  if (
    op.name.startsWith("record.") ||
    op.name.startsWith("my.") ||
    op.name.startsWith("party.") ||
    op.name === "state.resolve"
  ) {
    const object = (input as { object?: unknown } | null)?.object;
    return typeof object === "string" ? object : null;
  }
  const prefix = op.name.split(".")[0] ?? "";
  return isCoreObject(prefix) ? prefix : null;
}

type AuditOutcome = "ok" | "forbidden" | "denied" | "review" | "error";

const SECRET_KEY = /pass(word)?|secret|token|api[-_]?key|authori[sz]ation|cookie/i;
const REDACTED = "[redacted]";

/** Deep-copies `value` with secret-looking keys (and `extra` keys) replaced by "[redacted]". */
export function redactInput(value: unknown, extra: readonly string[] = []): unknown {
  if (Array.isArray(value)) return value.map((item) => redactInput(item, extra));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, v]) => [
        key,
        SECRET_KEY.test(key) || extra.includes(key) ? REDACTED : redactInput(v, extra),
      ]),
    );
  }
  return value;
}

/** Two read-audit summaries as one: lists under the same key are joined, without repeats. */
function mergeReadAudit(
  into: Record<string, unknown> | null,
  summary: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...into };
  for (const [key, value] of Object.entries(summary)) {
    const before = out[key];
    out[key] =
      Array.isArray(before) && Array.isArray(value) ? [...new Set([...before, ...value])] : value;
  }
  return out;
}

/**
 * The input keys an audit row leaves out: the operation's own `redact` and `auditRedact`, and the
 * restricted fields of the object it names (ADR 0811), so no row holds an author's restricted
 * words, even a refused write's.
 */
function auditRedactions(op: AnyOperation, input: unknown): readonly string[] {
  const extra = [...(op.auditRedact ?? []), ...restrictedInputKeys(input)];
  return extra.length ? [...(op.redact ?? []), ...extra] : (op.redact ?? []);
}

/**
 * Reads by humans are not audited; every write, refusal and non-human call is. A non-human read
 * that succeeds is counted in core_audit_read_counts instead of getting its own row (ADR 0090);
 * one that fails or is refused still gets a full audit row.
 */
function isAudited(op: AnyOperation, actor: Actor): boolean {
  return op.risk !== "read" || actor !== "human" || op.auditReads === true;
}

/** The UTC hour a read is counted in: 'YYYY-MM-DDTHH:00:00.000Z'. */
export function readCountHour(at: string): string {
  return `${at.slice(0, 13)}:00:00.000Z`;
}

/** Who, within the actor, a read is counted against: the connected app, extension or automation. */
function readCaller(ctx: InvocationContext): string {
  const o = ctx.origin;
  return o.sessionId ?? o.extensionId ?? ctx.extension?.id ?? o.automationId ?? o.clientId ?? "";
}

/**
 * A read count's later `last_at`, the row's or the new one: SQLite's scalar `max`, Postgres's
 * `greatest` (Postgres has no scalar `max`).
 */
function laterOf() {
  return sql<string>`greatest(core_audit_read_counts.last_at, excluded.last_at)`;
}

/** Counts one successful non-human read (an upsert of one row). Never throws. */
async function countRead(
  op: AnyOperation,
  ctx: InvocationContext,
  at: string,
  simulated: boolean,
): Promise<void> {
  try {
    await ctx.db.batch([
      ctx.db.query
        .insertInto("core_audit_read_counts")
        .values({
          hour: readCountHour(at),
          actor: ctx.actor,
          user_id: ctx.user.id,
          caller: readCaller(ctx),
          operation: op.name,
          count: 1,
          simulated: simulated ? 1 : 0,
          first_at: at,
          last_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["hour", "actor", "user_id", "caller", "operation"]).doUpdateSet((eb) => ({
            count: eb("core_audit_read_counts.count", "+", 1),
            simulated: eb("core_audit_read_counts.simulated", "+", eb.ref("excluded.simulated")),
            last_at: laterOf(),
          })),
        ),
    ]);
  } catch (error) {
    console.error("failed to count read", op.name, errorForLog(error));
  }
}

function defaultSummary(output: unknown, changes: RecordChange[]): unknown {
  if (changes.length) {
    return {
      count: changes.length,
      // A shift's warnings are recorded with its write (stage 45, ADR 0622).
      records: changes.slice(0, 50).map(({ object, id, action, warnings }) => ({
        object,
        id,
        action,
        ...(warnings?.length
          ? { warnings: warnings.map(({ code, account }) => ({ code, account })) }
          : {}),
      })),
    };
  }
  if (output && typeof output === "object") {
    const o = output as Record<string, unknown>;
    if (typeof o.id === "string") return { id: o.id };
    if (Array.isArray(o.items)) return { count: o.items.length };
  }
  return null;
}

interface AuditRow {
  id: string;
  op: AnyOperation;
  ctx: InvocationContext;
  input: unknown;
  at: string;
  gate: GateDecision;
  outcome: AuditOutcome;
  result?: unknown;
  error?: OperationError;
  pendingActionId?: string | null;
}

function auditInsert(db: CrmDb, row: AuditRow): Compilable {
  return db.query.insertInto("core_audit").values({
    id: row.id,
    at: row.at,
    operation: row.op.name,
    risk: row.op.risk,
    actor: row.ctx.actor,
    user_id: row.ctx.user.id,
    origin: JSON.stringify(originSchema.parse(row.ctx.origin)),
    input: JSON.stringify(redactInput(row.input, auditRedactions(row.op, row.input)) ?? null),
    result:
      row.result === undefined
        ? null
        : JSON.stringify(
            row.op.redactResult ? redactInput(row.result, row.op.redactResult) : row.result,
          ),
    gate_decision: row.gate,
    outcome: row.outcome,
    error: row.error ? JSON.stringify(row.error.toJSON()) : null,
    pending_action_id: row.pendingActionId ?? null,
  });
}

/** Bytes of JSON per audit-changes statement; one bound value is kept under 2 MB. */
const CHANGES_CHUNK_BYTES = 500_000;

/**
 * core_audit_changes rows as few statements as possible: each inserts a chunk from one JSON
 * parameter via json_each, so bulk operations touching thousands of records stay within the
 * statements-per-invocation and bound-parameter limits. Rows keep their order.
 */
function auditChangeInserts(
  db: CrmDb,
  auditId: string,
  at: string,
  rows: { o: string; r: string; a: string; d: string }[],
): (Compilable | CompiledQuery)[] {
  const statements: (Compilable | CompiledQuery)[] = [];
  let chunk: typeof rows = [];
  let bytes = 0;
  const flush = () => {
    if (!chunk.length) return;
    const json = JSON.stringify(chunk);
    statements.push(
      sql`
        INSERT INTO core_audit_changes (audit_id, object_type, record_id, action, diff, at)
        SELECT ${auditId}, j.value ->> 'o', j.value ->> 'r', j.value ->> 'a',
          CAST(j.value ->> 'd' AS jsonb), CAST(${at} AS timestamptz)
        FROM jsonb_array_elements(CAST(${json} AS jsonb)) WITH ORDINALITY AS j(value, n)
        ORDER BY j.n
      `.compile(db.query),
    );
    chunk = [];
    bytes = 0;
    return;
  };
  for (const row of rows) {
    const size = row.d.length + row.r.length + 64;
    if (bytes + size > CHANGES_CHUNK_BYTES) flush();
    chunk.push(row);
    bytes += size;
  }
  flush();
  return statements;
}

/** Writes a standalone audit row (refusals and failures). Never throws. Not in test mode. */
async function auditAlone(row: AuditRow): Promise<void> {
  if (row.ctx.simulate) return;
  try {
    await row.ctx.db.batch([auditInsert(row.ctx.db, row)]);
  } catch (error) {
    console.error("failed to write audit row", row.op.name, errorForLog(error));
  }
}

function activityStatements(
  db: CrmDb,
  author: { userId: string | null; actor: Actor | OutsideActor },
  now: string,
  id: string,
  activity: SystemActivityInput,
  /** At a carried clock (ADR 1060): the real time, which the row is created at. */
  realNow?: string,
): Compilable[] {
  const statements: Compilable[] = [
    db.query.insertInto("core_activity").values({
      id,
      type: "system",
      subject: activity.subject,
      body: activity.body ?? null,
      payload: JSON.stringify(activity.payload),
      occurred_at: activity.occurredAt ?? now,
      author_user_id: author.userId,
      // core_activity.author_actor predates the extension actor; extension posts are `system`,
      // and so are posts from a customer's, the public's, a device's or a practitioner's call (no
      // staff user wrote them).
      author_actor:
        author.actor === "extension" ||
        author.actor === "customer" ||
        author.actor === "public" ||
        author.actor === "device" ||
        author.actor === "practitioner"
          ? "system"
          : author.actor,
      created_at: realNow ?? now,
      updated_at: realNow ?? now,
    }),
  ];
  const links = [
    ...new Map(activity.links.map((l) => [`${l.object}:${l.id}`, l] as const)).values(),
  ];
  if (links.length) {
    statements.push(
      db.query
        .insertInto("core_activity_links")
        .values(links.map((l) => ({ activity_id: id, object_type: l.object, record_id: l.id }))),
    );
  }
  return statements;
}

/** Field changes flagged `track: "timeline"` become a system activity on the record. */
function timelineActivity(
  operation: string,
  change: RecordChange,
  diff: FieldDiff,
): SystemActivityInput | null {
  if (change.action !== "update") return null;
  const object = getObject(change.object);
  if (!object) return null;
  const tracked = object.fields.filter((f) => f.track === "timeline" && f.name in diff);
  if (!tracked.length) return null;
  const labels = tracked.map((f) => f.label);
  const display = change.timeline?.labels ?? {};
  return {
    subject: change.timeline?.subject ?? `${labels.join(", ")} changed`,
    payload: {
      kind: "field_change",
      operation,
      object: change.object,
      recordId: change.id,
      changes: tracked.map((f) => ({
        field: f.name,
        label: f.label,
        before: diff[f.name]?.before ?? null,
        after: diff[f.name]?.after ?? null,
        ...(display[f.name]
          ? {
              beforeLabel: display[f.name]?.before ?? null,
              afterLabel: display[f.name]?.after ?? null,
            }
          : {}),
      })),
    },
    links: change.timeline?.links ?? [{ object: change.object, id: change.id }],
  };
}

/**
 * When applying an approved action: fails with ConflictError if a record the human approved a
 * change to has changed meanwhile (a previewed field's current value is not its preview `before`).
 */
function assertUnchangedSincePreview(
  approval: Pick<ApplyingApproval, "preview">,
  changes: readonly RecordChange[],
): void {
  for (const change of changes) {
    if (change.action === "create" || !change.before) continue;
    const previewed = approval.preview.find(
      (p) => p.object === change.object && p.id === change.id,
    );
    if (!previewed) continue;
    for (const [field, values] of Object.entries(previewed.diff)) {
      if (!(field in change.before)) continue;
      if (!matchesPreviewValue(change.before[field], values.before)) {
        throw new ConflictError(
          `The ${change.object} ${change.id} changed after this was queued (${field}), so the ` +
            "approved change no longer matches what was reviewed",
          { object: change.object, id: change.id, field },
        );
      }
    }
  }
}

/** Provisional id → real id, matching the action's creates in order. */
function bindProvisional(
  approval: ApplyingApproval,
  changes: RecordChange[],
): Record<string, string> {
  const creates = changes.filter((c) => c.action === "create");
  const used = new Set<RecordChange>();
  const bindings: Record<string, string> = {};
  for (const p of approval.provisional) {
    const match = creates.find((c) => c.object === p.object && !used.has(c));
    if (!match) continue;
    used.add(match);
    bindings[p.id] = match.id;
  }
  return bindings;
}

/**
 * Runs one operation for one caller. Throws typed OperationErrors: ValidationError,
 * ForbiddenError, GateDeniedError, PendingApprovalError (queued for review), NotFoundError,
 * ConflictError.
 */
/** How many times a call is re-run when an assignment rule's round-robin state moved under it. */
const ASSIGNMENT_RETRIES = 5;

class AssignmentRetry extends Error {
  override name = "AssignmentRetry";
}

/**
 * The database refused an automatic discount's use past its limit (migration 0953, ADR 0693):
 * another order took the last one at the same moment. The buyer typed no code for it, so the
 * call is priced again once rather than refused.
 */
function isDealTaken(error: unknown): boolean {
  return ruleCode(error) === "core_discount_use_auto_limit";
}

export function invokeOperation<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: AnyInvocationContext,
): Promise<OperationOutput<O>> {
  // In its database's client scope (stage 66 step 5, ADR 0617), when no entry set one: what the
  // operation keeps at module level is that client's. A single client: called as it is.
  return inDatabaseScope(databaseOf(ctx.db), () => invokeInScope(op, rawInput, ctx));
}

async function invokeInScope<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: AnyInvocationContext,
): Promise<OperationOutput<O>> {
  // A call for a customer or the public takes its own short path: no role, no queue, no
  // staff capabilities (invokeOutside below). Which path is decided by the context's shape,
  // set by the adapter from the session it verified, never by anything in the input.
  if (isOutside(ctx)) return invokeOutside(op, rawInput, ctx);
  if ((ctx as { principal?: unknown }).principal !== undefined || !ctx.user) {
    throw new OperationError("internal", "An invocation is for staff or for a principal, not both");
  }
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await invokeOnce(op, rawInput, ctx, attempt);
    } catch (error) {
      if (!(error instanceof AssignmentRetry)) throw error;
    }
  }
}

async function invokeOnce<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: InvocationContext,
  attempt: number,
): Promise<OperationOutput<O>> {
  if (ctx.carriedAt !== undefined) {
    checkCarriedClock(ctx.carriedAt);
    // The audit row and anything this call posts keep the real time beside the carried one.
    ctx = {
      ...ctx,
      origin: { ...ctx.origin, carried: { at: ctx.carriedAt, realAt: new Date().toISOString() } },
    };
  } else if (ctx.origin.carried) {
    // Only the pipeline marks a call carried: a mark that came with no carried clock is dropped.
    const { carried: _dropped, ...origin } = ctx.origin;
    ctx = { ...ctx, origin };
  }
  const now = ctx.carriedAt ?? (ctx.clock?.() ?? new Date()).toISOString();
  // Audience first (ADR 0402, ADR 0411): a caller the operation is not open to gets the answer
  // an unknown name gets, before the input is looked at, so nothing tells them it exists.
  // The audit log holds any text as its actor since migration 0400: it is checked here instead.
  if (!(ACTORS as readonly string[]).includes(ctx.actor)) {
    throw new OperationError("internal", "Unknown actor");
  }
  if (!allowsAudience(op, staffPrincipal(ctx.user))) throw new UnknownOperationError(op.name);
  // A staff-only tool-only operation (ADR 0621) is reached only from a tool's run. One open to
  // customers too is tool-only for them alone (ADR 0414): staff call it directly.
  if (op.toolOnly && !isOpenOutside(op) && !(ctx.actor === "extension" && ctx.extension?.tool)) {
    throw new UnknownOperationError(op.name);
  }
  // Build is the product's to turn off (ADR 1420): then every `build.*` operation is refused here,
  // for every caller, before its input is looked at. Saved views and dashboards (view.*,
  // dashboard.*) are not Build's: a person and the Assistant call them as before.
  if (isBuildOperation(op.name) && !productHasBuild()) {
    throw new ForbiddenError(BUILD_OFF_MESSAGE, { rule: "product_build_off" });
  }
  const parsed = op.input.safeParse(rawInput);
  // A staff account with a pack role (ADR 0436) may call only what the role lists. Read from the
  // account on every call, not from what the adapter resolved (beside the registry's own read,
  // so it adds no round trip), and refused whatever the input: such an account learns nothing
  // about any other operation, not even whether its input was valid.
  // The same statement reads the permissions a human admin granted the account (ADR 0449).
  const [rights] = await Promise.all([
    ctx.user.id === SYSTEM_USER.id
      ? ({ packRole: null, grants: [] } as StaffRights)
      : loadStaffRights(ctx.db.query, ctx.user.id),
    // Extension objects and fields join the field registry (ADR 0023); cheap when unchanged.
    parsed.success ? refreshSchemaRegistry(ctx.db.query) : null,
  ]);
  const { packRole, grants } = rights;
  // The limit to today: the account's pack role's when the role is what allows this call (not a
  // pack permission granted to it, ADR 0600), or one a tool run carries for its caller.
  const roleToday: TodayLimits | undefined = roleLimitsFor(rights, op) ?? ctx.roleToday;
  // The day it holds to: a tool run's, carried from the call that started it; else this call's.
  const roleTodayAt = ctx.roleTodayAt ?? now;
  // The limit to the People the account looks after (ADR 0889), the same way.
  const roleLooksAfter: LooksAfterLimit | undefined =
    roleLooksAfterFor(rights, op, ctx.user.id) ?? ctx.roleLooksAfter;
  // And the reach through the records that name the account (ADR 0755), the same way.
  const roleMine: MineLimit | undefined = roleMineFor(rights, op, ctx.user.id) ?? ctx.roleMine;
  // And what the role makes or changes itself (ADR 1001), the same way.
  const roleWrites: WritesLimit | undefined =
    roleWritesFor(rights, op, ctx.user.id) ?? ctx.roleWrites;
  if (packRole && !staffRightsReach(rights, op)) {
    const error = packRoleRefusal(packRole, op);
    const gate = evaluateGate(
      { actor: ctx.actor, risk: op.risk, bulkSize: 1 },
      await loadApprovalPolicy(ctx.db.query),
      ctx.floor,
    );
    await auditAlone({
      id: newId("audit"),
      op,
      ctx,
      input: rawInput,
      at: now,
      pendingActionId: ctx.approval?.actionId ?? null,
      gate: gate.decision,
      outcome: "forbidden",
      error,
    });
    throw error;
  }
  // A change to how the system is set up (an extension, a schema change) is made in the web admin,
  // never from a device session such as the company's app on a phone (stage 60 decision 8, ADR
  // 0872): neither by approving one (approval.approve's own check) nor by calling it directly.
  if (ctx.origin.staffDevice && (op.risk === "extension" || op.risk === "schema")) {
    const error = new ForbiddenError(`Do ${op.name} on a computer: it changes the setup`, {
      operation: op.name,
      reason: "review_on_computer",
    });
    await auditAlone({
      id: newId("audit"),
      op,
      ctx,
      input: rawInput,
      at: now,
      pendingActionId: ctx.approval?.actionId ?? null,
      gate: "deny",
      outcome: "forbidden",
      error,
    });
    throw error;
  }
  if (!parsed.success) {
    throw new ValidationError(`Invalid input for ${op.name}`, { issues: parsed.error.issues });
  }
  // Relative filter values ({ $relative: "me" }, "startOfMonth", …) resolve per call (ADR 0103).
  const input: unknown = resolveInputFilter(op.name, parsed.data, ctx.user.id, now);
  const audited = isAudited(op, ctx.actor);
  const auditId = newId("audit");
  const pendingActionId = ctx.approval?.actionId ?? null;
  const base = { id: auditId, op, ctx, input, at: now, pendingActionId } as const;

  // Gate first (pure, after one settings read) so refusals record what it would have decided.
  const policy = await loadApprovalPolicy(ctx.db.query);
  const bulkSize = op.bulkSize ? op.bulkSize(input) : 1;
  const gate: GateResult = evaluateGate(
    { actor: ctx.actor, risk: op.risk, bulkSize },
    policy,
    ctx.floor,
  );
  let decision: GateDecision = gate.decision;
  // Bookkeeping (opening a change set, revoking a token) is never queued; deny still applies.
  if (op.bookkeeping && decision === "review") decision = "auto";
  // The host's own system step (ADR 0520): never queued from the system origin; deny applies.
  if (op.hostStep && ctx.origin.surface === "system" && decision === "review") decision = "auto";
  // A person's own tool (`humanOnly` or `personApproves`, with a permission, ADR 0513) writing
  // its extension's records, run because a person called it or approved it (ADR 0699): the call
  // was already a person's act, so the policy does not queue its writes a second time (a batch of
  // codes stopped part way under `cautious`, its write left pending for codes nobody holds). The
  // deploy floor still applies, as does a deny; a tool an AI called runs only once approved.
  if (
    decision === "review" &&
    gate.floorDecision !== "review" &&
    personsOwnRun(ctx) &&
    writtenByPersonsTool(ctx, input)
  ) {
    decision = "auto";
  }
  // Some changes always wait for a person (extension installs and upgrades, ADR 0041).
  // A person's own fields and settings (a gym's booking rules, ADR 0507): anyone else's write of
  // one waits for a person, as an AI's publish does (ADR 0480).
  // An operation's own rule for when a call waits (a staff discount over the limit, ADR 0691).
  const forced =
    op.alwaysReview === true ||
    (Array.isArray(op.alwaysReview) && op.alwaysReview.includes(ctx.actor)) ||
    (!ctx.approval &&
      ALWAYS_REVIEWED_PUBLISHERS.includes(ctx.actor) &&
      !writtenByPersonsTool(ctx, input) &&
      (await touchesPersonApproves(ctx.db.query, op.name, input))) ||
    (!ctx.approval &&
      decision === "auto" &&
      op.reviewWhen !== undefined &&
      (await op.reviewWhen(input, ctx.db.query)));
  if (forced && decision === "auto" && !ctx.approval) decision = "review";
  // The builder (stage 87, ADR 1090): Publish is the review, so a change on the draft (its dry
  // run) and its replay on live by the person publishing are never queued. The deploy floor and a
  // deny still apply, and an AI's live call (no dry run) is judged as usual.
  if (
    decision === "review" &&
    ctx.origin.surface === "build" &&
    gate.floorDecision !== "review" &&
    (ctx.actor === "human" || ctx.simulate)
  ) {
    decision = "auto";
  }
  // Applied by the adjudicator, asked again: what a person approves may have joined the action
  // since it was queued (a family link on a merge, ADR 0540). Then it is a person's to apply.
  if (
    ctx.approval?.approvedBy === ADJUDICATOR_PRINCIPAL &&
    ALWAYS_REVIEWED_PUBLISHERS.includes(ctx.actor) &&
    (await touchesPersonApproves(ctx.db.query, op.name, input))
  ) {
    throw new ConflictError(
      "This now changes something only a person approves, so it waits for a person.",
      { rule: "person_approves" },
    );
  }
  // What routed it to review (ADR 0204): the adjudicator never approves floor or forced reviews.
  let reviewSource: ReviewSource = forced
    ? "always"
    : gate.floorDecision === "review"
      ? "floor"
      : gate.policyDecision === "review"
        ? "policy"
        : "dependency";
  // A write that refers to a record still pending creation can only be queued after it.
  const provisionalRefs = op.risk === "read" ? [] : findProvisionalIds(rawInput);
  // (Test mode reports what the gate decides: its provisional ids stand for real ones.)
  // (The builder's draft names its dry run's provisional ids, carried to live ones at Publish.)
  if (
    decision === "auto" &&
    provisionalRefs.length &&
    !ctx.approval &&
    !ctx.simulate &&
    ctx.origin.surface !== "build"
  ) {
    decision = "review";
  }

  if (op.actors && !op.actors.includes(ctx.actor)) {
    const error = new ForbiddenError(`${op.name} cannot be called by ${ctx.actor} actors`, {
      actor: ctx.actor,
      allowed: op.actors,
    });
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  let extensionCaller = ctx.extension;
  if (ctx.actor === "extension" || (ctx.actor === "automation" && ctx.extension)) {
    // The runtime passes the caller; an approved pending action re-run by an admin does not, so
    // it is loaded from the extension principal's installed manifest.
    const caller = ctx.extension ?? (await loadExtensionCaller(ctx.db, ctx.user.id));
    if (caller) extensionCaller = caller;
    const grant = caller
      ? checkGrant(caller.id, caller.permissions, {
          operation: op.name,
          risk: op.risk,
          object: operationObject(op, input),
        })
      : { ok: false as const, reason: "Extension calls need the calling extension" };
    if (!grant.ok) {
      const error = new ForbiddenError(grant.reason, {
        extension: caller?.id ?? null,
        operation: op.name,
      });
      await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
      throw error;
    }
  }
  // A pack role replaces what the account's own role grants (ADR 0436); pack permissions granted
  // to it add up with it (ADR 0600).
  if (!staffMayCall(ctx.user, rights, op, input)) {
    const error = packRole
      ? packRoleRefusal(packRole, op)
      : op.packRestricted
        ? // A restricted tool (ADR 0625): admins hold it, anyone else by an admin's grant.
          new ForbiddenError(
            `${op.name} needs ${(op.packPermissions ?? []).join(" or ") || "an admin"}, which admins hold and an admin may grant`,
            {
              role: ctx.user.role,
              permission: (op.packPermissions ?? []).join(" or ") || op.permission,
              restricted: true,
            },
          )
        : new ForbiddenError(`Your role (${ctx.user.role}) cannot ${op.name}`, {
            role: ctx.user.role,
            permission: op.permission,
          });
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  if (ctx.grantedPermissions && !ctx.grantedPermissions.includes(op.permission)) {
    const error = new ForbiddenError(
      `This connection was not granted the scope ${op.name} needs (${op.permission}). ` +
        "Reconnect the app with a wider scope, if your role allows it.",
      { permission: op.permission, granted: ctx.grantedPermissions },
    );
    await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
    throw error;
  }
  if (decision === "deny") {
    const error = new GateDeniedError(`The approval policy does not allow ${op.name}`, gate);
    await auditAlone({ ...base, gate: "deny", outcome: "denied", error });
    throw error;
  }

  const writes: (Compilable | CompiledQuery)[] = [];
  // Work a handler's helpers asked to do once its writes are all queued (HandlerContext.beforeCommit).
  const beforeCommits: (() => Promise<void>)[] = [];
  const changes: RecordChange[] = [];
  const activities: Compilable[] = [];
  // Applying an approved action, or a call it makes (ADR 0022 amendment, 2026-11-22): every
  // change in the order it was made, this call's own and those its calls committed, for binding
  // the preview's provisional ids, which the dry run assigned in the same order.
  const applyingLog: RecordChange[] = [];
  const applyingFor =
    (ctx.approval || ctx.applying) && !ctx.simulate
      ? {
          preview: ctx.approval?.preview ?? ctx.applying?.preview ?? [],
          report: (made: readonly RecordChange[]) => {
            applyingLog.push(...made);
          },
        }
      : undefined;
  let preChecked = false;
  // A read that returned restricted text asks for its audit row (stage 56, ADR 0830).
  const readAudit: { summary: Record<string, unknown> | null } = { summary: null };
  // Live topics (ADR 1030): what a live read names, and what a tool's run committed elsewhere.
  const relayed: string[] = [];
  if (op.live && ctx.live)
    ctx.live.caller = liveCallerOf(staffPrincipal(ctx.user), ctx.live.session);
  const liveCtx: HandlerContext = {
    operation: op.name,
    actor: ctx.actor,
    user: ctx.user,
    principal: staffPrincipal(ctx.user),
    records: recordAccess({ db: ctx.db.query, principal: staffPrincipal(ctx.user) }),
    origin: ctx.origin,
    now,
    ...(ctx.carriedAt ? { carriedAt: ctx.carriedAt } : {}),
    auditId,
    db: ctx.db.query,
    floor: ctx.floor ?? {},
    grantedPermissions: ctx.grantedPermissions,
    permissionGrants: packRole ? [] : grants,
    ...(ctx.followerBudget ? { followerBudget: ctx.followerBudget } : {}),
    ...(roleToday ? { roleToday, roleTodayAt } : {}),
    ...(roleLooksAfter ? { roleLooksAfter } : {}),
    ...(roleMine ? { roleMine } : {}),
    ...(roleWrites ? { roleWrites } : {}),
    ...(ctx.markStanding ? { markStanding: ctx.markStanding } : {}),
    ...(ctx.markGiven ? { markGiven: ctx.markGiven } : {}),
    reason: ctx.reason,
    ...(ctx.approval
      ? {
          approval: {
            actionId: ctx.approval.actionId,
            approvedBy: ctx.approval.approvedBy,
            preview: ctx.approval.preview,
          },
        }
      : {}),
    ...(op.risk === "read" && !ctx.simulate
      ? {
          auditRead: (summary: Record<string, unknown>) => {
            readAudit.summary = mergeReadAudit(readAudit.summary, summary);
          },
        }
      : {}),
    write: (...statements) => {
      writes.push(...statements);
    },
    beforeCommit: (fn) => {
      beforeCommits.push(fn);
    },
    recordChange: (change) => {
      changes.push(change);
      applyingLog.push(change);
    },
    postActivity: (activity) => {
      const id = newId("activity");
      activities.push(
        // The system user is not a core_user row (users.ts): its posts have no author (stage 25:
        // an order paid or expired by the host posts on the buyer's timeline).
        ...activityStatements(
          ctx.db,
          { userId: ctx.user.id === SYSTEM_USER.id ? null : ctx.user.id, actor: ctx.actor },
          now,
          id,
          activity,
          ctx.origin.carried?.realAt,
        ),
      );
      return id;
    },
    afterCommit,
    live: liveHandle({ operation: op.name, live: op.live === true, read: ctx.live, relayed }),
    ...(ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
    ...(ctx.integrations ? { integrations: ctx.integrations } : {}),
    ...(ctx.blobs ? { blobs: ctx.blobs } : {}),
    ...(ctx.media ? { media: ctx.media } : {}),
    ...(ctx.upload ? { upload: ctx.upload } : {}),
    ...(extensionCaller ? { extension: extensionCaller } : {}),
    ...(ctx.models ? { models: ctx.models } : {}),
    ...(ctx.judge ? { judge: ctx.judge } : {}),
    ...(ctx.personsWords ? { personsWords: ctx.personsWords } : {}),
    ...(ctx.assistantTurn ? { assistantTurn: ctx.assistantTurn } : {}),
    ...(ctx.widgetCache ? { widgetCache: ctx.widgetCache } : {}),
    ...(ctx.updater ? { updater: ctx.updater } : {}),
    ...(ctx.vectors ? { vectors: ctx.vectors } : {}),
    ...(ctx.aiEnv ? { aiEnv: ctx.aiEnv } : {}),
    ...(ctx.events && !ctx.simulate ? { events: ctx.events } : {}),
    ...(ctx.automationHost ? { automationHost: ctx.automationHost } : {}),
    ...(ctx.buildPreview ? { buildPreview: ctx.buildPreview } : {}),
    ...(ctx.assistantThreads ? { assistantThreads: ctx.assistantThreads } : {}),
    ...(ctx.voice ? { voice: ctx.voice } : {}),
    ...(ctx.agentJobs ? { agentJobs: ctx.agentJobs } : {}),
    ...(ctx.hostMail ? { hostMail: ctx.hostMail } : {}),
    // A staff call is never the desk origin's own: only the secret and the origin go through.
    ...(ctx.desk ? { desk: { secret: ctx.desk.secret, origin: ctx.desk.origin } } : {}),
    ...((ctx.desk?.origin ?? ctx.deskOrigin)
      ? { deskOrigin: (ctx.desk?.origin ?? ctx.deskOrigin) as string }
      : {}),
    ...(ctx.personCodes ? { personCodes: ctx.personCodes } : {}),
    ...(ctx.intake ? { intake: ctx.intake } : {}),
    ...(op.name.startsWith("address.") && ctx.addresses ? { addresses: ctx.addresses } : {}),
    ...(ctx.guesses ? { guesses: ctx.guesses } : {}),
    pipeline: {
      crm: ctx.db,
      resolve: (name) => ctx.resolveOperation?.(name),
      invoke: async (name, nestedInput, nested) => {
        // An approved action is applied whole or not at all: before its first call commits,
        // the same dry run shows whether a call it makes would need its own approval.
        if (ctx.approval && !preChecked) {
          preChecked = true;
          await assertAppliesWhole();
        }
        // A handler may ask for a nested call to be simulated (the builder's dry run of its
        // draft, ADR 1090): it can only make the call do less. A simulated call stays simulated.
        return invokeNested(name, nestedInput, nested, ctx.simulate ?? nested.simulate);
      },
    },
  };
  // A simulated call (test mode, or one a dry-run handler made) reads with the dry run's
  // read-only database and guarded runtimes too (approvals/dry-run.ts); its writes are dry-run
  // with `dryRunCtx`, which builds on this.
  const simRefused: string[] = [];
  const handlerCtx: HandlerContext = ctx.simulate
    ? readOnlyContext(liveCtx, (uses) => simRefused.push(uses))
    : liveCtx;

  /**
   * A simulated read that reached something a simulation does not touch (a gatekeeper, a model):
   * it answers the not-run placeholder, and the test report (or the dry run's notes) say so,
   * rather than failing the automation step or the dry run.
   */
  function notRunRead(error: unknown): unknown {
    const sim = ctx.simulate as TestSimulation;
    const uses = error instanceof RunsOnApprovalError ? error.uses : "the database (a write)";
    const note = `${op.name} was not run in ${sim.dryRun ? "the dry run" : "test mode"}: it uses ${uses}, and it would run for real.`;
    if (sim.dryRun) sim.notes?.push(runsOnApprovalNote([uses]));
    else sim.notRun?.push({ operation: op.name, note });
    return notRunPlaceholder(op.name, note);
  }

  /** A simulated read that caught a refusal itself: answered, and the refusal still noted. */
  function noteCaughtRefusals(): void {
    const sim = ctx.simulate;
    if (!sim || !simRefused.length) return;
    if (sim.dryRun) sim.notes?.push(runsOnApprovalNote(simRefused));
    else {
      sim.notRun?.push({
        operation: op.name,
        note: `Part of ${op.name} was not run in test mode: it uses ${[...new Set(simRefused)].join(", ")}.`,
      });
    }
  }

  /**
   * Runs another operation through the full pipeline for a handler (`pipeline.invoke`). In a dry
   * run (`simulate` given) the nested call is simulated too, never committed or queued.
   */
  function invokeNested(
    name: string,
    nestedInput: unknown,
    nested: NestedInvocation,
    simulate: TestSimulation | undefined = ctx.simulate,
  ): Promise<unknown> {
    const target = ctx.resolveOperation?.(name);
    if (!target) throw new UnknownOperationError(name);
    // A carried clock (ADR 1060) is set by the demo job only, and kept by every call under it.
    if (
      nested.carriedAt !== undefined &&
      nested.carriedAt !== ctx.carriedAt &&
      op.name !== "demo.step"
    ) {
      throw new ForbiddenError("Only the demo job carries a clock", {
        rule: "carried_clock_setter",
      });
    }
    const carriedAt = nested.carriedAt ?? ctx.carriedAt;
    return invokeOperation(target, nestedInput, {
      db: ctx.db,
      ...(ctx.floor ? { floor: ctx.floor } : {}),
      ...(ctx.clock ? { clock: ctx.clock } : {}),
      ...(carriedAt ? { carriedAt } : {}),
      approvalExpiryDays: ctx.approvalExpiryDays,
      resolveOperation: ctx.resolveOperation,
      actor: nested.actor,
      user: nested.user,
      origin: nested.origin,
      grantedPermissions: nested.grantedPermissions,
      approval: nested.approval,
      reason: nested.reason,
      ...(ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
      ...(ctx.integrations ? { integrations: ctx.integrations } : {}),
      ...(ctx.blobs ? { blobs: ctx.blobs } : {}),
      ...(ctx.models ? { models: ctx.models } : {}),
      ...(ctx.judge ? { judge: ctx.judge } : {}),
      ...(ctx.widgetCache ? { widgetCache: ctx.widgetCache } : {}),
      ...(ctx.vectors ? { vectors: ctx.vectors } : {}),
      ...(ctx.aiEnv ? { aiEnv: ctx.aiEnv } : {}),
      ...(ctx.onCommitted ? { onCommitted: ctx.onCommitted } : {}),
      ...(ctx.onQueued ? { onQueued: ctx.onQueued } : {}),
      ...(ctx.embedViaEvents ? { embedViaEvents: true } : {}),
      ...(ctx.events ? { events: ctx.events } : {}),
      ...(ctx.automationHost ? { automationHost: ctx.automationHost } : {}),
      ...(ctx.buildPreview ? { buildPreview: ctx.buildPreview } : {}),
      ...(ctx.assistantThreads ? { assistantThreads: ctx.assistantThreads } : {}),
      ...(ctx.voice ? { voice: ctx.voice } : {}),
      ...(ctx.agentJobs ? { agentJobs: ctx.agentJobs } : {}),
      ...(ctx.personCodes ? { personCodes: ctx.personCodes } : {}),
      // Where a hand-over page is (ADR 0753), for a pack's tool starting one: the address only.
      ...((ctx.desk?.origin ?? ctx.deskOrigin)
        ? { deskOrigin: (ctx.desk?.origin ?? ctx.deskOrigin) as string }
        : {}),
      // An approved update or rollback is applied through here (approval.approve).
      ...(ctx.updater ? { updater: ctx.updater } : {}),
      // A call an approved action makes: checked against the reviewed preview, and its changes
      // reported back for binding provisional ids.
      ...(applyingFor && !simulate ? { applying: applyingFor } : {}),
      ...(simulate ? { simulate } : {}),
    });
  }

  /** The handler's context for a dry run (approvals/dry-run.ts): nothing it does is real. */
  const dryRunCtx = (overlay: Overlay, sink: DrySink): HandlerContext =>
    dryRunContext(handlerCtx, overlay, sink, invokeNested, ctx.simulate);

  /**
   * Applying an approved action whose handler makes calls (ADR 0022 amendment, 2026-11-22): the
   * dry run is run again, now, before any of its calls commits. If one would need its own
   * approval, nothing of the action is applied: it waits (approval.ts), rather than applying the
   * calls before that one and stopping there.
   */
  async function assertAppliesWhole(): Promise<void> {
    if (!runsInDryRun(op)) return;
    const overlay = await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now);
    let held: string | undefined;
    try {
      held = (await dryRunHandler(op, input, (sink) => dryRunCtx(overlay, sink))).held;
    } catch {
      // The check could not tell (a dry run that fails): the real run decides, as before.
      return;
    }
    if (held) throw new NeedsOwnApprovalError(op.name, held);
  }

  const fail = async (error: unknown, gateDecision: GateDecision = "auto"): Promise<never> => {
    const typed = toOperationError(error);
    if (audited) await auditAlone({ ...base, gate: gateDecision, outcome: "error", error: typed });
    throw typed;
  };

  // A pack role limited to the People its holder looks after (ADR 0889): a record of someone
  // else's is not found and an operation it cannot check is refused, before anything runs (queued,
  // simulated or overlaid included); a list holds it in its own query (record.list).
  try {
    await holdRoleLooksAfter(ctx.db.query, roleLooksAfter, op.name, input);
    // And the reach through the records that name the account (ADR 0755), the same way.
    await holdRoleMine(ctx.db.query, roleMine, op.name, input, Date.parse(now));
    // And what it makes or changes itself (ADR 1001).
    await holdRoleWrites(ctx.db.query, roleWrites, op.name, input);
  } catch (error) {
    return fail(error, decision);
  }

  // An agent's grant (ADR 0344). It can only tighten: `auto` stays what the gate said. The handler
  // is dry-run first, because whether a write fills a field or changes a value decides where it
  // goes; a write that changes nothing has nothing to route.
  const guard = ctx.approval || ctx.simulate ? undefined : ctx.grantGuard;
  let origin = ctx.origin;
  let guardRouted = false;
  if (guard && (op.risk === "read" || op.bookkeeping)) {
    // Neither can wait for review: bookkeeping is never queued, so it needs the grant as a read does.
    if (!guard.allowsRead(op)) {
      const error = new ForbiddenError(
        `${op.name} is not part of this agent's grant. Carry on without it, or say what you need in your report.`,
        { operation: op.name },
      );
      await auditAlone({ ...base, gate: decision, outcome: "forbidden", error });
      throw error;
    }
  } else if (guard) {
    let planned: RecordChange[] = [];
    if (op.risk !== "outbound" && !op.name.startsWith("x.") && guard.needsChanges(op)) {
      try {
        const overlay = await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now);
        planned = await dryRunChanges(op, input, (sink) => dryRunCtx(overlay, sink));
      } catch (error) {
        return fail(error, decision);
      }
    }
    const route = await guard.route(op, planned, now, ctx.db.query);
    if (route === "auto") {
      guardRouted = true;
    } else {
      // A person looks at it: never the adjudicator.
      decision = "review";
      reviewSource = "always";
      if (route === "outside") {
        origin = { ...ctx.origin, sessionId: outsideSession(guard.jobId, newId("changeSet")) };
      }
    }
  }

  // An operation whose input is never stored (ADR 0923) is never queued: where it would wait for
  // approval, it is refused, saying why, and its input is kept nowhere (a pending action would
  // hold it whole). The audit row takes the operation's redactions.
  if (op.neverQueued && decision === "review" && !ctx.approval) {
    const error = new GateDeniedError(
      `${op.name} would have to wait for approval here, and it cannot: a waiting call keeps its ` +
        "input, and this one's input is never kept. Ask an admin to let a " +
        "person run it without approval, or run it as a person whose calls do not wait.",
      { rule: "never_queued", operation: op.name, source: reviewSource },
    );
    await auditAlone({ ...base, gate: "review", outcome: "denied", error });
    throw error;
  }

  if (ctx.simulate && op.risk !== "read") {
    return simulateWrite(op, rawInput, input, ctx, dryRunCtx, {
      now,
      bulkSize,
      decision,
      reason: gate,
    }) as Promise<OperationOutput<O>>;
  }

  // A call the host makes as the system user from the system origin is never queued (COS-51, ADR
  // 0520 amendment of 2026-12-08): nobody could apply it (approving re-runs it as its user, and the
  // system user is no one's), so it would sit unseen. Host steps and bookkeeping never get here;
  // any other such call the gate would queue is refused, saying why, audited and logged.
  if (
    decision === "review" &&
    !ctx.approval &&
    ctx.origin.surface === "system" &&
    ctx.user.id === SYSTEM_USER.id
  ) {
    const error = new GateDeniedError(
      `${op.name} was refused: a system step cannot wait for review, because nobody could ` +
        "approve it. Make it a host step if it carries out what a person or a declaration " +
        "already set, or change the approval floor or policy that sends it to review.",
      { rule: "system_review", operation: op.name, source: reviewSource },
    );
    await auditAlone({ ...base, gate: "review", outcome: "denied", error });
    console.error(`system step refused: ${op.name} would wait for review`, {
      operation: op.name,
      source: reviewSource,
      origin: ctx.origin,
    });
    throw error;
  }

  if (decision === "review" && !ctx.approval) {
    let queued: Awaited<ReturnType<typeof prepareQueuedAction>>;
    let notices: Compilable[] = [];
    try {
      const overlay = await loadSessionOverlay(ctx.db.query, origin.sessionId, now);
      queued = await prepareQueuedAction({
        op,
        rawInput,
        input,
        db: ctx.db,
        actor: ctx.actor,
        user: ctx.user,
        origin,
        grantedPermissions: ctx.grantedPermissions,
        reason: ctx.reason,
        bulkSize,
        now,
        expiryDays: ctx.approvalExpiryDays,
        overlay,
        reviewSource,
        dryRun: () => dryRunHandler(op, input, (sink) => dryRunCtx(overlay, sink)),
      });
      if (queued.changeSetCreated && ctx.actor !== "human") {
        notices = await pendingApprovalNotice(ctx, queued.pending.changeSetId, now);
      }
    } catch (error) {
      return fail(error, "review");
    }
    try {
      await ctx.db.batch([
        ...queued.statements,
        ...notices,
        ...(op.risk !== "read" && ctx.inBatch
          ? ctx.inBatch({ kind: "queued", pending: queued.pending })
          : []),
        auditInsert(ctx.db, {
          ...base,
          pendingActionId: queued.actionId,
          gate: "review",
          outcome: "review",
          result: { pendingActionId: queued.actionId, changeSetId: queued.pending.changeSetId },
        }),
      ]);
    } catch (error) {
      return fail(error, "review");
    }
    if (ctx.onQueued) {
      try {
        ctx.onQueued(
          {
            actionId: queued.actionId,
            changeSetId: queued.pending.changeSetId,
            operation: op.name,
            reviewSource,
          },
          ctx,
        );
      } catch (error) {
        console.error("post-queue hook failed", op.name, errorForLog(error));
      }
    }
    throw new PendingApprovalError(queued.pending);
  }

  // Reads by an MCP session see its pending actions applied (ADR 0022); reads in test mode see
  // the run's simulated writes (ADR 0133).
  if (op.risk === "read" && (ctx.origin.sessionId || ctx.simulate) && isSimulatedRead(op.name)) {
    const overlay =
      ctx.simulate?.overlay ?? (await loadSessionOverlay(ctx.db.query, ctx.origin.sessionId, now));
    if (!overlay.empty) {
      let output: unknown;
      try {
        output = await overlayRead(op.name, input as Record<string, unknown>, overlay, async () => {
          const checked = op.output.safeParse(await op.handler(input, handlerCtx));
          if (!checked.success) {
            throw new OperationError("invalid_output", `${op.name} returned an invalid result`, {
              issues: checked.error.issues,
            });
          }
          return checked.data;
        });
      } catch (error) {
        if (ctx.simulate && isDryRunRefusal(error)) return notRunRead(error) as OperationOutput<O>;
        return fail(error);
      }
      noteCaughtRefusals();
      if (audited && !ctx.simulate) await countRead(op, ctx, now, true);
      return output as OperationOutput<O>;
    }
  }

  let result: unknown;
  try {
    // A pack role limited to today reaches only today's records of its objects (ADR 0553):
    // held before the operation runs, a list's in its own query.
    const limited = roleToday
      ? await holdRoleToday(ctx.db.query, roleToday, op.name, input, Date.parse(roleTodayAt))
      : input;
    result = await op.handler(limited as typeof input, handlerCtx);
    // What the handler's helpers gathered over the whole call (one notice per person, not one per
    // record a bulk write touched), queued last, in this same batch.
    for (let i = 0; i < beforeCommits.length; i++)
      await (beforeCommits[i] as () => Promise<void>)();
  } catch (error) {
    if (ctx.simulate && op.risk === "read" && isDryRunRefusal(error)) {
      return notRunRead(error) as OperationOutput<O>;
    }
    return fail(error, decision);
  }
  if (op.risk === "read") noteCaughtRefusals();

  if (op.risk === "read" && (writes.length || changes.length || activities.length)) {
    return fail(new OperationError("internal", `${op.name} is a read but queued writes`));
  }

  let bindings: Record<string, string> = {};
  if (ctx.approval || ctx.applying) {
    // Its own changes against what the reviewer saw (a call it made checks its own, before it
    // commits). An approved action binds its provisional ids to every create in the order the
    // dry run made them: its own and those its calls made.
    try {
      assertUnchangedSincePreview(ctx.approval ?? (ctx.applying as AppliedPreview), changes);
    } catch (error) {
      return fail(error, decision);
    }
    if (ctx.approval) bindings = bindProvisional(ctx.approval, applyingLog);
  }

  const deferred = isAfterCommit(result) ? result : null;
  let output: unknown;
  if (!deferred) {
    const checked = op.output.safeParse(result);
    if (!checked.success) {
      return fail(
        new OperationError("invalid_output", `${op.name} returned an invalid result`, {
          issues: checked.error.issues,
        }),
      );
    }
    output = checked.data;
  }

  const statements: (Compilable | CompiledQuery)[] = [...writes];
  const changeRows: { o: string; r: string; a: string; d: string }[] = [];
  const marked: MarkedChange[] = [];
  for (const change of changes) {
    const diff = change.diff ?? diffRecords(change.before, change.after);
    const assigned = change.assignment ? diff[change.assignment.field] : undefined;
    if (assigned && change.assignment) assigned.assignedBy = change.assignment.rule;
    const timeline = timelineActivity(op.name, change, diff);
    if (timeline) handlerCtx.postActivity(timeline);
    changeRows.push({ o: change.object, r: change.id, a: change.action, d: JSON.stringify(diff) });
    marked.push(markedChange(change, diff));
  }
  // Who stands behind each value written (ADR 0590), in this batch: what routine mail reads.
  if (op.risk !== "read" && marked.length && !ctx.simulate) {
    // A bulk-write operation is bulk whatever its size: an import's last chunk of one record.
    const bulk = isBulkOperation(op.name, bulkSize) || op.risk === "bulk-write";
    statements.push(
      ...(await markStatements(
        ctx.db.query,
        marked,
        staffStanding(ctx),
        ctx.user.id,
        now,
        ctx.markGiven,
      )),
      // And the journey signals the write made (stage 53, ADR 0802), standing as its marks do.
      ...signalStatements({ db: ctx.db.query }, changes, {
        standing: staffStanding(ctx),
        bulk,
        now,
      }),
      // And the tallies of its counted signals (stage 82, ADR 1020).
      ...(await tallyStatements(ctx.db.query, changes, { bulk, now })),
    );
  }
  statements.push(...activities);
  // Records whose text changed must be re-embedded exactly once (ADR 0154 amendment): where the
  // stage 5 events consumer embeds (`embedViaEvents`), it does so from the record events this call
  // emits and no queue row is written; otherwise (no embed role, local dev, tests, scripts) they
  // are queued in this batch for the post-commit drain and the cron.
  // Operations that queue their own embeddings (erase, sync) decide exactly what to queue.
  const embedding =
    op.risk === "read" ||
    SELF_ENQUEUEING.has(op.name) ||
    (ctx.events && ctx.embedViaEvents && !ctx.simulate)
      ? null
      : embeddingQueueStatement(ctx.db.query, changes, now);
  if (embedding) statements.push(embedding);
  // What the public reads of content moved on (stage 28, ADR 0442): a cached public read is
  // keyed by its object's generation, bumped here in the change's own batch.
  if (op.risk !== "read") statements.push(...contentGenerationWrites(changes, now));

  const summary = readAudit.summary
    ? readAudit.summary
    : op.auditSummary && !deferred
      ? op.auditSummary(output, input)
      : defaultSummary(output, changes);
  if (readAudit.summary) {
    // A read of restricted text: its own row, a person's included, naming ids only.
    statements.push(
      auditInsert(ctx.db, { ...base, gate: decision, outcome: "ok", result: readAudit.summary }),
    );
  } else if (audited && op.risk === "read" && !op.auditReads) {
    // A successful non-human read: counted, not audited row by row (ADR 0090).
    if (!ctx.simulate) await countRead(op, ctx, now, false);
  } else if (audited) {
    statements.push(
      auditInsert(ctx.db, { ...base, gate: decision, outcome: "ok", result: summary ?? null }),
      ...auditChangeInserts(ctx.db, auditId, now, changeRows),
    );
  }
  if (ctx.approval) {
    // Applied: the pending action and its audit row commit with the change itself.
    statements.push(
      ctx.db.query
        .updateTable("core_pending_action")
        .set({
          status: "applied",
          status_reason: null,
          applied_audit_id: audited ? auditId : null,
          bindings: JSON.stringify(bindings),
          result: JSON.stringify(summary ?? null),
          decided_by: ctx.approval.approvedBy,
          decided_at: now,
        })
        .where("id", "=", ctx.approval.actionId)
        .where("status", "=", "pending"),
    );
  }

  // The record changes become automation events (ADR 0130), jobs in this same batch (stage 68
  // step 8): they exist if and only if the change commits, and the commit's notice wakes the worker.
  let events: AutomationQueueMessage[] = [];
  if (ctx.events && changes.length) {
    const origin = eventOriginOf({
      actor: ctx.actor,
      userId: ctx.user.id,
      origin: ctx.origin,
      operation: op.name,
      auditId,
      bulk: isBulkOperation(op.name, bulkSize),
    });
    events = recordEventMessages(auditId, now, origin, changes);
    statements.push(...ctx.events.statements(ctx.db, events, now));
  }
  if (op.risk !== "read" && ctx.inBatch) {
    statements.push(...ctx.inBatch({ kind: "applied", output, deferred: Boolean(deferred) }));
  }
  // The live topics it changed (stage 74, ADR 1310 decision 37): a notice each, in this batch, so
  // a socket hears of it only once it commits, from whichever process made it.
  const topics = op.risk === "read" ? [] : announcedTopics(changes, relayed, Boolean(ctx.simulate));
  if (topics.length && ctx.events?.announce) statements.push(...ctx.events.announce(topics));

  if (statements.length) {
    try {
      await ctx.db.batch(statements);
    } catch (error) {
      // A round-robin assignment state moved under this call (ADR 0246): nothing was written,
      // so the call runs again from the start with fresh state.
      if (isAssignmentConflict(error) && attempt < ASSIGNMENT_RETRIES) {
        throw new AssignmentRetry();
      }
      // An automatic discount's last use taken a moment before (ADR 0693): priced again once,
      // the order then goes through without it. Nothing of this attempt was written.
      if (isDealTaken(error) && attempt < 1) throw new AssignmentRetry();
      // A race the database decided: the operation may read again and say what happened.
      if (op.explainFailure) {
        const explained = await op
          .explainFailure(toOperationError(error), input, handlerCtx)
          .catch(() => null);
        if (explained) return fail(explained, decision);
      }
      return fail(error, decision);
    }
  }

  if (guardRouted) guard?.applied(changes);
  // Committed: a call an approved action made reports what it made, for that action's bindings.
  ctx.applying?.report(applyingLog);

  if (statements.length && ctx.onCommitted) {
    try {
      ctx.onCommitted({
        operation: op.name,
        changes: changes.map(({ object, id, action }) => ({ object, id, action })),
        embeddingsQueued: Boolean(embedding) || SELF_ENQUEUEING.has(op.name),
        topics,
      });
    } catch (error) {
      console.error("post-commit hook failed", op.name, errorForLog(error));
    }
  }

  // Committed: the events' jobs with it.
  if (events.length) ctx.events?.committed?.(events);

  if (deferred) {
    const checked = op.output.safeParse(await runAfterCommit(deferred));
    if (!checked.success) {
      throw new OperationError("invalid_output", `${op.name} returned an invalid result`, {
        issues: checked.error.issues,
      });
    }
    output = checked.data;
  }
  return output as OperationOutput<O>;
}

/** What a dry run collects (approvals/dry-run.ts). */
interface DrySink {
  changes: RecordChange[];
  /** A call the handler made would itself wait for review. */
  held: { operation: string } | null;
  /** What the dry run refused to touch (another runtime, a direct write). */
  refused: string[];
  /** Notes for the reviewer, from this dry run and the calls it simulated. */
  notes: string[];
}

/** The reviewer's note for a call that runs, at least in part, only once approved. */
function runsOnApprovalNote(uses: readonly string[]): string {
  return (
    `Runs on approval: it uses ${[...new Set(uses)].join(", ")}, which a dry run does not ` +
    "touch, so what that part does is not shown here. Nothing has been done yet."
  );
}

/** What a handler would change, with its writes discarded (an agent grant's dry run). */
async function dryRunChanges(
  op: AnyOperation,
  input: unknown,
  dryCtx: (sink: DrySink) => HandlerContext,
): Promise<RecordChange[]> {
  return (await dryRunHandler(op, input, dryCtx)).changes;
}

/**
 * Dry-runs a handler (ADR 0022): its output and what it would change, with nothing written, sent
 * or run for real (approvals/dry-run.ts). An extension tool that may write is not run at all. A
 * handler that reaches something a dry run cannot simulate is stopped there: the call is queued
 * with no preview and a note that it runs on approval (`refused`).
 */
async function dryRunHandler(
  op: AnyOperation,
  input: unknown,
  dryCtx: (sink: DrySink) => HandlerContext,
): Promise<DryRunResult> {
  if (!runsInDryRun(op)) return { output: null, changes: [], notRun: true };
  const sink: DrySink = { changes: [], held: null, refused: [], notes: [] };
  let result: unknown;
  try {
    result = await op.handler(input, dryCtx(sink));
  } catch (error) {
    if (isDryRunRefusal(error)) {
      sink.refused.push(
        error instanceof RunsOnApprovalError ? error.uses : "the database (a direct write)",
      );
      return {
        output: null,
        changes: [],
        notes: [...sink.notes, runsOnApprovalNote(sink.refused)],
        refused: [...new Set(sink.refused)],
      };
    }
    // A call the handler makes would itself wait for review: the dry run ends there, and this
    // call is queued with what it would change so far. On approval it runs for real, and that
    // call goes through the gate again (approval.ts: this one then waits for it).
    if (sink.held && error instanceof PendingApprovalError) {
      return {
        output: null,
        changes: sink.changes,
        held: sink.held.operation,
        notes: [
          ...sink.notes,
          `It calls ${sink.held.operation}, which needs its own approval. While it does, ` +
            "approving this is refused and nothing of it is applied: ask for " +
            `${sink.held.operation} on its own, or reject this.`,
        ],
      };
    }
    throw error;
  }
  let output: unknown = null;
  if (!isAfterCommit(result)) {
    const checked = op.output.safeParse(result);
    output = checked.success ? checked.data : null;
  }
  // Refused but caught by the handler: the preview leaves that part out, and says so.
  const notes = sink.refused.length
    ? [...sink.notes, runsOnApprovalNote(sink.refused)]
    : sink.notes;
  return { output, changes: sink.changes, ...(notes.length ? { notes } : {}) };
}

/**
 * The context any simulated call's handler runs with (approvals/dry-run.ts): its database handle
 * and `pipeline.crm` are read-only and every other runtime answers reads only. A test-mode or
 * nested read gets this; a dry-run write gets `dryRunContext`, which builds on it.
 */
function readOnlyContext(
  handlerCtx: HandlerContext,
  refused: (uses: string) => void,
): HandlerContext {
  const crm = readOnlyCrm(handlerCtx.pipeline.crm);
  const db = crm.query;
  return {
    ...handlerCtx,
    ...dryRunHosts(handlerCtx, refused),
    db,
    records: recordAccess({ db, principal: handlerCtx.principal }),
    pipeline: { ...handlerCtx.pipeline, crm },
    // Nothing gathered for a commit that never happens.
    beforeCommit: undefined,
  };
}

/**
 * The context a handler is dry-run with (approvals/dry-run.ts). On top of `readOnlyContext`: its
 * writes, changes and posts are collected or discarded, and the operations it runs through
 * `pipeline.invoke` are simulated (test mode's path) over their own overlay layered on this dry
 * run's, so a nested call is neither committed nor queued and nothing it would do leaks into the
 * session's overlay. What they would change joins this dry run's preview.
 */
function dryRunContext(
  handlerCtx: HandlerContext,
  overlay: Overlay,
  sink: DrySink,
  invokeNested: (
    name: string,
    input: unknown,
    nested: NestedInvocation,
    simulate: TestSimulation,
  ) => Promise<unknown>,
  simulate: TestSimulation | undefined,
): HandlerContext {
  const base = readOnlyContext(handlerCtx, (uses) => sink.refused.push(uses));
  const nestedSimulation: TestSimulation = simulate ?? {
    ...createTestSimulation(),
    overlay: new LayeredOverlay(overlay),
    dryRun: true,
    collect: (changes) => sink.changes.push(...changes),
    notes: sink.notes,
  };
  return {
    ...base,
    write: () => {},
    recordChange: (change) => {
      sink.changes.push(change);
    },
    ...(base.recordHostChange
      ? {
          recordHostChange: (change: RecordChange) => {
            sink.changes.push(change);
          },
        }
      : {}),
    postActivity: () => newId("activity"),
    simulation: overlay,
    pipeline: {
      ...base.pipeline,
      invoke: async (name, input, nested) => {
        try {
          return await invokeNested(name, input, nested, nestedSimulation);
        } catch (error) {
          // Only this dry run's own simulation: in test mode a pending call is the run's answer.
          if (!simulate && error instanceof PendingApprovalError) {
            sink.held = { operation: error.pending.operation };
          }
          throw error;
        }
      },
    },
  };
}

/** One line on why the gate decided what it did, for test-mode reports. */
function gateReason(gate: GateResult, op: AnyOperation, actor: Actor, bulkSize: number): string {
  const what = `${op.risk}${bulkSize > 1 ? ` of ${bulkSize} records` : ""}`;
  const floor = gate.floorDecision ? `; the deployment floor says ${gate.floorDecision}` : "";
  return `${gate.preset} policy: ${actor} ${what} → ${gate.policyDecision}${floor}`;
}

/** The title a create or change would give its record, from the overlay or the diff. */
function writeTitle(
  object: string,
  record: { object: string; id: string; record: Record<string, unknown> | null } | undefined,
  diff: FieldDiff,
): string | null {
  if (record?.record) {
    const title = simulatedTitle({ ...record, state: "live", actionId: "", changeSetId: "" });
    if (title) return title;
  }
  const titleField = getObject(object)?.titleField;
  const value =
    (titleField ? diff[titleField]?.after : undefined) ??
    diff.title?.after ??
    diff.name?.after ??
    diff.displayName?.after ??
    diff.subject?.after;
  return typeof value === "string" ? value : null;
}

/**
 * Test mode (ADR 0133): records the gate's decision, dry-runs the handler as the approval queue
 * does, adds the simulated records to the run's overlay and returns the simulated output (or
 * throws PendingApprovalError when the gate would queue it). Nothing is written.
 */
async function simulateWrite(
  op: AnyOperation,
  rawInput: unknown,
  input: unknown,
  ctx: InvocationContext,
  dryCtx: (overlay: Overlay, sink: DrySink) => HandlerContext,
  info: { now: string; bulkSize: number; decision: GateDecision; reason: GateResult },
): Promise<unknown> {
  const sim = ctx.simulate as TestSimulation;
  const review = info.decision === "review" && !ctx.approval;
  sim.gates.push({
    operation: op.name,
    gate: info.decision,
    bulkSize: info.bulkSize,
    reason: gateReason(info.reason, op, ctx.actor, info.bulkSize),
  });
  const overlay = sim.overlay;
  let dry: DryRunResult | undefined;
  const queued = await prepareQueuedAction({
    op,
    rawInput,
    input,
    db: ctx.db,
    actor: ctx.actor,
    user: ctx.user,
    origin: ctx.origin,
    grantedPermissions: ctx.grantedPermissions,
    reason: ctx.reason,
    bulkSize: info.bulkSize,
    now: info.now,
    expiryDays: ctx.approvalExpiryDays,
    overlay,
    dryRun: async () => {
      dry = await dryRunHandler(op, input, (sink) => dryCtx(overlay, sink));
      if (sim.dryRun) {
        // A call a dry-run handler made: what cannot be simulated stops the outer dry run too,
        // and what it would change joins the outer preview.
        if (dry.notRun) throw new RunsOnApprovalError(`the extension tool ${op.name}`);
        if (dry.refused) throw new RunsOnApprovalError(dry.refused.join(", "));
        sim.collect?.(dry.changes);
        if (dry.notes) sim.notes?.push(...dry.notes);
      }
      return dry;
    },
  });
  overlay.add(queued.actionId, queued.pending.changeSetId, queued.records);
  for (const p of queued.preview) {
    sim.writes.push({
      object: p.object,
      id: p.id,
      action: p.action,
      title: writeTitle(
        p.object,
        queued.records.find((r) => r.object === p.object && r.id === p.id),
        p.diff,
      ),
      operation: op.name,
    });
  }
  if (op.name === "notification.send") {
    const out = (queued.pending.simulated ?? {}) as { userIds?: unknown };
    const userIds = Array.isArray(out.userIds) ? out.userIds.map(String) : [];
    const names = userIds.length
      ? await ctx.db.query
          .selectFrom("core_user")
          .select(["id", "name"])
          .where("id", "in", userIds)
          .execute()
      : [];
    const sent = input as { title?: string; type?: string };
    sim.notifications.push({
      to: userIds,
      toNames: userIds.map((id) => names.find((n) => n.id === id)?.name ?? id),
      type: sent.type ?? (ctx.actor === "automation" ? "automation.message" : "system.message"),
      title: String(sent.title ?? ""),
    });
  }
  if (review) {
    throw new PendingApprovalError({
      ...queued.pending,
      message: `${sim.dryRun ? "Dry run" : "Test mode"}: ${op.name} would wait for approval (${gateReason(info.reason, op, ctx.actor, info.bulkSize)}). Nothing was queued.`,
    });
  }
  // Test mode cannot run this (an extension tool that may write, or a call that reaches another
  // runtime): the report says so, and the step gets a placeholder it can read instead of null.
  const ran = dry as DryRunResult | undefined;
  if (ran?.notRun || ran?.refused) {
    const note = ran.notRun
      ? `${op.name} was not run in test mode: it is an extension tool, and it would run for real.`
      : `${op.name} was not run in test mode: it uses ${ran.refused?.join(", ")}, and it would run for real.`;
    sim.notRun?.push({ operation: op.name, note });
    return notRunPlaceholder(op.name, note);
  }
  return queued.pending.simulated;
}

/**
 * The `approval.pending` notice for a change set a non-human actor just opened (ADR 0130): its
 * user for MCP and the assistant, the admins for automations and extensions. Committed with the
 * pending action; a failure to plan it never blocks the queueing.
 */
async function pendingApprovalNotice(
  ctx: InvocationContext,
  changeSetId: string,
  now: string,
): Promise<Compilable[]> {
  const toAdmins = ctx.actor === "automation" || ctx.actor === "extension";
  const who =
    ctx.actor === "automation"
      ? `The automation ${ctx.origin.automationId ?? ""}`.trim()
      : ctx.actor === "extension"
        ? `The extension ${ctx.extension?.id ?? ctx.origin.extensionId ?? ""}`.trim()
        : (ctx.origin.clientName ?? "An AI agent");
  try {
    const plan = await notifyStatements(
      ctx.db.query,
      {
        to: toAdmins ? [{ role: "admin" }] : [{ userId: ctx.user.id }],
        type: "approval.pending",
        title: `${who} is waiting for your approval`,
        body: "Review the changes in the Approvals inbox.",
        link: { kind: "approval", changeSetId },
        dedupeKey: `approval:${changeSetId}`,
        source: {
          actor: ctx.actor,
          userId: ctx.user.id,
          ...(ctx.origin.automationId ? { automationId: ctx.origin.automationId } : {}),
          ...(ctx.origin.runId ? { runId: ctx.origin.runId } : {}),
        },
      },
      now,
    );
    return plan.statements;
  } catch (error) {
    console.error("pending approval notice failed", error);
    return [];
  }
}

// --- Calls from outside the org (ADR 0402, ADR 0412) ----------------------------------------------

/**
 * Everything an adapter supplies for one call by a customer or the public. It has no `user` and
 * no `actor`: the principal is the whole identity, resolved by the adapter from a customer
 * session (or the lack of one), and it carries no role and no staff capability.
 */
export interface OutsideInvocationContext {
  principal: OutsidePrincipal;
  db: CrmDb;
  /** Where the call came from. Default `{ surface: "client" }`. */
  origin?: Origin;
  /** The deploy-time floor. It can only refuse: a floor that asks for review refuses. */
  floor?: GateFloor;
  clock?: () => Date;
  /** As for staff calls: committed changes become automation events and embeddings. */
  events?: EventSink;
  embedViaEvents?: boolean;
  onCommitted?: (event: CommitEvent) => void;
  /** A live read's collector, as on a staff call (stage 83, ADR 1030). */
  live?: LiveRead;
  /**
   * Set by the runner, and only by it, when the call is made by a pack's tool that this
   * principal called (ADR 0414). The tool's operation calls are then the caller's own: the same
   * principal, the same seam. The host reads what the tool may do from its installed manifest.
   */
  tool?: { extension: string; tool: string };
  /** The extension runtime, so a tool open to this caller can run. */
  extensionHost?: ExtensionHost;
  /**
   * The Workers Rate Limiting binding for calls from outside the org: a customer is limited per
   * account and per operation (customers/limits.ts). Absent: not limited here.
   */
  rateLimit?: RateLimitBinding;
  /**
   * The limit per client address on operations open to the public (ADR 0940, public-limits.ts):
   * the bindings, one per tier. Absent: the adapter keeps no limiter (a test, a script), and
   * nothing is counted here; every adapter that serves people sets it.
   */
  publicLimits?: PublicLimitBindings;
  /**
   * Who the call is counted as: a keyed hash of the client's address, made by the adapter from the
   * connection (the HTTP surface) or from the client app's word (the binding), or the client app's
   * shared bucket. Never an address. Absent with `publicLimits`: one shared unknown bucket.
   */
  clientAddress?: ClientAddress;
  /**
   * The integration host, given only to a `hostInternal` core operation's handler (stage 25,
   * ADR 0429: `order.checkout` opens the payment provider's page for a buyer).
   */
  integrations?: IntegrationRuntime;
  /** As for staff calls: the adapter's statements in the call's own batch (ADR 0416). */
  inBatch?: InBatch | undefined;
  /**
   * Desk signing and enrolled devices (ADRs 0649 and 0780), given only to a `hostInternal` core
   * operation's handler. With `request`, set only by the desk origin's own handler, the call may
   * reach the `deskOnly` operations and nothing else.
   */
  desk?: DeskHost;
  /**
   * The keys of people's check-in codes and PINs (stage 51, ADR 0783), given only to a
   * `hostInternal` core operation's handler: `me.code`, `me.pin.set`.
   */
  personCodes?: PersonCodeKeys;
  /**
   * Where media originals are kept, given only to a `hostInternal` core operation's handler
   * called by a paired screen: `screen.picture` (issue #851) hands it a slide's pictures.
   */
  media?: MediaStore;
  /**
   * The public-write door's runtime (stage 29, ADR 0722), built by the adapter from the env-only
   * Turnstile secret: given only to the `intake.*` operations' handlers.
   */
  intake?: IntakeRuntime;
  /**
   * The host's address lookup (ADR 1690), built by the adapter from an env-only key: given only to
   * the `address.*` operations' handlers. Absent: every address is typed by hand.
   */
  addresses?: AddressLookup;
  /** Never set: these make a context a staff one. */
  user?: undefined;
  actor?: undefined;
}

/**
 * A call by an enrolled device holding a device role (ADR 0781), made only by the desk origin's
 * own handler, with the request (`desk.request`). The adapter says only `{ kind: "device" }`: the
 * pipeline resolves which device from its credential.
 */
export type DeviceInvocationContext = Omit<OutsideInvocationContext, "principal"> & {
  principal: DeviceCaller;
};

export type AnyInvocationContext =
  | InvocationContext
  | OutsideInvocationContext
  | DeviceInvocationContext;

/** The plain members of a host context, without its throwing getters. */
function pick(host: HandlerContext) {
  const { origin, now, auditId, db, floor, grantedPermissions, write, recordChange, postActivity } =
    host;
  return {
    operation: host.operation,
    origin,
    now,
    auditId,
    db,
    floor,
    grantedPermissions,
    write,
    recordChange,
    postActivity,
    afterCommit,
  };
}

function isOutside(
  ctx: AnyInvocationContext,
): ctx is OutsideInvocationContext | DeviceInvocationContext {
  const c = ctx as { principal?: unknown; user?: unknown; actor?: unknown };
  if (c.principal === undefined) return false;
  // Fail closed on a context that claims both: it is never treated as staff.
  if (c.user !== undefined || c.actor !== undefined) {
    throw new OperationError("internal", "An invocation is for staff or for a principal, not both");
  }
  return true;
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The principal as a plain, frozen value of a known kind, or a refusal. */
function outsidePrincipal(value: unknown): OutsidePrincipal | DeviceCaller {
  const p = (value ?? {}) as {
    kind?: unknown;
    customerId?: unknown;
    practitionerId?: unknown;
    personId?: unknown;
  };
  if (p.kind === "public") return Object.freeze({ kind: "public" });
  // Which device is the pipeline's to say, from the credential (ADR 0781): nothing else is read.
  if (p.kind === "device") return Object.freeze({ kind: "device" });
  if (
    p.kind === "customer" &&
    typeof p.customerId === "string" &&
    typeof p.personId === "string" &&
    ID.test(p.customerId) &&
    ID.test(p.personId)
  ) {
    return Object.freeze({ kind: "customer", customerId: p.customerId, personId: p.personId });
  }
  // A practitioner (ADR 0581): their account and their own Person, nothing else. Only these two
  // members are read, so a value that also says `customerId` is still only a practitioner.
  if (
    p.kind === "practitioner" &&
    typeof p.practitionerId === "string" &&
    typeof p.personId === "string" &&
    ID.test(p.practitionerId) &&
    ID.test(p.personId)
  ) {
    return Object.freeze({
      kind: "practitioner",
      practitionerId: p.practitionerId,
      personId: p.personId,
    });
  }
  throw new OperationError("internal", "Not a customer, practitioner or public principal");
}

/**
 * What a caller outside the org is told when something fails. An error an operation raised on
 * purpose goes out as it is. Anything else (a database error, a bug) goes out with its code and
 * nothing more: no SQL, no column or constraint names.
 */
/**
 * An allowance refusal as a customer is told it (stage 32b, ADR 0493), whether the host or the
 * database refused: the reason in words, and for no uses left the period's numbers, which are of
 * their own holder; never which record refused (a holder not theirs is someone else's), and never
 * a field name beyond the one they wrote.
 */
function outsideAllowance(error: OperationError): OperationError | null {
  const details = error.details as Partial<AllowanceRefusalDetails> & { field?: unknown };
  if (details?.rule !== "allowance") return null;
  const reason = details.reason;
  if (!reason) {
    // A rule of the write itself (a holder that cannot be changed under a use, a missing time).
    return new ValidationError(error.message, {
      rule: "allowance",
      ...(typeof details.field === "string" ? { field: details.field } : {}),
    });
  }
  const safe: AllowanceRefusalDetails = {
    rule: "allowance",
    reason,
    ...(reason === "no_uses_left" || reason === "spent_meanwhile"
      ? { period: details.period, uses: details.uses, used: details.used }
      : {}),
  };
  return error.code === "conflict"
    ? new ConflictError(allowanceMessage(safe), safe)
    : new ValidationError(allowanceMessage(safe), safe);
}

function outsideError(error: unknown): OperationError {
  const internal = () => new OperationError("internal", "Internal error");
  const allowance = outsideAllowance(
    error instanceof OperationError ? error : toOperationError(error),
  );
  if (allowance) return allowance;
  if (error instanceof OperationError) {
    // Even one the host raised itself: an internal error's words are for the log, not the caller.
    if (error.code !== "internal" && error.code !== "invalid_output") return error;
    console.error("outside call failed", error.message);
    return internal();
  }
  const typed = toOperationError(error);
  // Sold out (stage 26, a claim the database refused as an order commits): the buyer is told
  // there are not enough places, and no more than that (ADR 0433 decides what numbers to show).
  if (
    typed.code === "invalid_input" &&
    (typed.details as { rule?: unknown })?.rule === "capacity"
  ) {
    return new ValidationError("There are not enough places left", { rule: "capacity" });
  }
  // Sold out (stage 37, ADR 0680): the same, for a thing in stock. No numbers (the object's
  // `show` decides what outsiders are told, through stock.get).
  if (typed.code === "invalid_input" && (typed.details as { rule?: unknown })?.rule === "stock") {
    return new ValidationError("There are not enough in stock", { rule: "stock" });
  }
  // A discount given while the buyer's payment page was being opened (migration 0951, ADR 0690):
  // their own checkout, so they are told to pay again for the new price, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "price_changed"
  ) {
    return typed;
  }
  // A free trial another start took a moment before (migration 0531, ADR 0489): the caller's own
  // start, so they are told to start again (which gives them that page), and no more than that.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "trial_held") {
    return typed;
  }
  // Their own second order for something sold once per Person, started at the same moment
  // (migration 0581, ADR 0512): told it is held, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "once_per_person"
  ) {
    return typed;
  }
  // A discount's last use taken by another order a moment before (migration 0953, ADR 0693): the
  // one answer a code that does not apply gets, whatever the reason.
  if (
    typed.code === "invalid_input" &&
    (typed.details as { rule?: unknown })?.rule === "code_not_valid"
  ) {
    return typed;
  }
  // An automatic price's last use taken twice in a row at the same moment: told to start again.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "deal_taken") {
    return typed;
  }
  // The same for a continuation offer's page (migration 0532, ADR 0491): the caller's own offer.
  const offerRule = (typed.details as { rule?: unknown })?.rule;
  if (typed.code === "conflict" && (offerRule === "offer_held" || offerRule === "offer_changed")) {
    return typed;
  }
  // A guardian's write whose link ended before it committed (migration 0650's guard, ADR 0540):
  // the Person is not there for them, as the seam would have said a moment later.
  if (typed.code === "not_found") return typed;
  // A class a booking was for cancelled while it was being made (migration 0670), and a class
  // carrying as many unpaid holds as it may (migration 0690, ADR 0560): what the caller is told
  // is the class's own state, or "try again shortly", the same whatever the cause.
  if (typed.code === "conflict" && (typed.details as { rule?: unknown })?.rule === "state_closed") {
    return typed;
  }
  if (typed.code === "rate_limited") return typed;
  // Their own address change, closed by another of their calls (or staff) meanwhile (migration
  // 0990, ADR 0712): told so, and no more than that.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "email_change_closed"
  ) {
    return typed;
  }
  // What must be agreed to changed while this was being planned (the `agreements` guard, stage
  // 44, ADR 0644): the caller looks again and is asked for what is due now. The counter is one
  // for the whole host, so this says nothing about any Person.
  if (
    typed.code === "conflict" &&
    (typed.details as { rule?: unknown })?.rule === "agreements_changed"
  ) {
    return typed;
  }
  // A desk claim that lost a race (ADR 0649): the tablet is told so, and nothing more.
  if (
    typed.code === "conflict" &&
    ["desk_code_taken", "device_code_taken"].includes(
      String((typed.details as { rule?: unknown })?.rule),
    )
  ) {
    return typed;
  }
  console.error("outside call failed", errorForLog(error));
  if (typed.code === "conflict")
    return new ConflictError("A record with that value already exists");
  if (typed.code === "invalid_input") return new ValidationError("A value is not allowed");
  if (typed.code === "plan_limit") return typed;
  return internal();
}

interface OutsideAudit {
  id: string;
  op: AnyOperation;
  actor: OutsideActor;
  /**
   * The customer account, the enrolled device (dev_…), the practitioner account (prc_…), or null
   * for the public.
   */
  subjectId: string | null;
  origin: Origin;
  input: unknown;
  at: string;
  gate: GateDecision;
  outcome: AuditOutcome;
  result?: unknown;
  error?: OperationError;
}

function outsideAuditInsert(db: CrmDb, row: OutsideAudit): Compilable {
  return db.query.insertInto("core_audit").values({
    id: row.id,
    at: row.at,
    operation: row.op.name,
    risk: row.op.risk,
    actor: row.actor,
    user_id: row.subjectId,
    origin: JSON.stringify(row.origin),
    input: JSON.stringify(redactInput(row.input, auditRedactions(row.op, row.input)) ?? null),
    result:
      row.result === undefined
        ? null
        : JSON.stringify(
            row.op.redactResult ? redactInput(row.result, row.op.redactResult) : row.result,
          ),
    gate_decision: row.gate,
    outcome: row.outcome,
    error: row.error ? JSON.stringify(row.error.toJSON()) : null,
    pending_action_id: null,
  });
}

/**
 * A device's call outside its role (ADR 0781), audited as that device's before it is refused, as
 * a pack role's refusal is. Its input is not kept: it was never looked at.
 */
async function auditDeviceRefusal(
  db: CrmDb,
  op: AnyOperation,
  origin: Origin | undefined,
  at: string,
  deviceId: string,
  error: OperationError,
): Promise<void> {
  try {
    await db.batch([
      outsideAuditInsert(db, {
        id: newId("audit"),
        op,
        actor: "device",
        subjectId: deviceId,
        origin: originSchema.parse(origin ?? { surface: "client" }),
        input: undefined,
        at,
        gate: "deny",
        outcome: "forbidden",
        error,
      }),
    ]);
  } catch (failure) {
    console.error("failed to write audit row", op.name, errorForLog(failure));
  }
}

/** Who a call is counted as per caller (public-limits.ts). */
function limitedCaller(principal: OutsidePrincipal | DevicePrincipal): LimitedCaller {
  if (principal.kind === "customer") return { kind: "customer", customerId: principal.customerId };
  if (principal.kind === "practitioner") {
    return { kind: "practitioner", practitionerId: principal.practitionerId };
  }
  return { kind: "public" };
}

const NOTICE_EVERY_MS = 60 * 60 * 1000;
// One client's each (stage 66 step 5, ADR 0617): the notice goes to that client's admins.
const downNotices = clientState(() => ({ at: 0 }));

/**
 * A count the rate limiting binding could not make (the call went through, ADR 0940): the admins
 * are told once a day, tried at most once an hour per isolate. Never fails the call.
 */
function limiterDown(ctx: OutsideInvocationContext | DeviceInvocationContext, now: string) {
  return (what: string) => {
    const at = Date.now();
    const notice = downNotices.get();
    if (at - notice.at < NOTICE_EVERY_MS) return;
    notice.at = at;
    void tellAdmins(
      ctx.db,
      "Rate limits are not working",
      `Calls from outside (${what} and others) could not be counted against the rate limits, so ` +
        "they are going through unlimited. A rate limiting binding (PUBLIC_*_RATE_LIMIT) is " +
        "missing from this deployment or failing: see the status page and docs/deploying.md, " +
        "Rate limits. Wrong promo codes are still counted.",
      `${PUBLIC_LIMIT_DOWN_NOTICE}${now.slice(0, 10)}`,
      now,
    );
  };
}

/** `ctx.guesses` for an operation that declares `publicLimit.guesses` (ADR 0940). */
function guessesFor(
  op: AnyOperation,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  principal: OutsidePrincipal | DevicePrincipal,
  rawInput: unknown,
  now: string,
): { guesses?: ReturnType<typeof guessCounter> } {
  const limit = publicLimitOf(op);
  if (!limit?.guesses) return {};
  return {
    guesses: guessCounter(
      ctx.db,
      {
        caller: limitedCaller(principal),
        address: ctx.clientAddress,
        order: guestHandle(limit.perCaller?.by, rawInput),
      },
      limit.guesses,
      now,
      { surge: ctx.publicLimits?.codeSurge, onDown: limiterDown(ctx, now) },
    ),
  };
}

/** `ctx.refused` (ADR 0940): one hit on the operation's per-address count, refused when over. */
function refusedCounter(
  op: AnyOperation,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  now: string,
): () => Promise<void> {
  return async () => {
    const limit = publicLimitOf(op);
    if (!limit || !ctx.publicLimits) return;
    const who = ctx.clientAddress ?? UNKNOWN_ADDRESS;
    await countHit(
      addressBinding(ctx.publicLimits, who, limit),
      addressCountKey(who, op),
      op.name,
      limiterDown(ctx, now),
    );
  };
}

/**
 * Runs one operation for a customer or the public:
 *
 *   audience → validate → gate (allow or refuse) → handler → write check at the seam → audit
 *
 * What it leaves out is the point. There is no role check, because a customer has no role: the
 * audience is the permission, and the visibility seam decides which records. Nothing is queued
 * for review. The handler gets no staff user, no staff actor, no nested invocation, and none of
 * the model, integration or extension capabilities.
 *
 * Writes are audited with field diffs like any write. Successful reads are counted, not audited
 * row by row (ADR 0090). A read that fails writes nothing: anyone can cause one.
 */
async function invokeOutside<O extends AnyOperation>(
  op: O,
  rawInput: unknown,
  ctx: OutsideInvocationContext | DeviceInvocationContext,
  /** Priced again once after an automatic discount's last use was taken (ADR 0693). */
  retried = false,
): Promise<OperationOutput<O>> {
  const given = outsidePrincipal(ctx.principal);
  const now = (ctx.clock?.() ?? new Date()).toISOString();
  // The same answer as a name that is not registered, before the input is looked at.
  if (!allowsAudience(op, given)) throw new UnknownOperationError(op.name);
  // Some operations exist for a customer only inside a tool they called (ADR 0414).
  if (op.toolOnly && !ctx.tool) throw new UnknownOperationError(op.name);
  if (given.kind === "device") {
    // A device calls only from the desk origin's own handler, and never from inside a tool: a
    // tool it started makes its own calls as the extension (ADR 0781).
    if (!ctx.desk?.request || op.deskOnly || ctx.tool) throw new UnknownOperationError(op.name);
  } else if (Boolean(op.deskOnly) !== Boolean(ctx.desk?.request) || (op.deskOnly && ctx.tool)) {
    // The desk origin's calls exist only for its own handler, and that handler reaches nothing
    // else (ADR 0649): a desk request on any other operation is told it does not exist.
    throw new UnknownOperationError(op.name);
  }
  // The pipeline's device check (ADR 0781): which enrolled device, from its credential, and
  // whether its device role reaches this operation, before the input is looked at. A refusal
  // outside its role is audited, as a pack role's is.
  let device: DeviceCall | null = null;
  if (given.kind === "device") {
    const call = await resolveDeviceCall(
      ctx.db.query,
      ctx.desk,
      ctx.desk?.request,
      op,
      now,
      rawInput,
    );
    if ("refused" in call) {
      await auditDeviceRefusal(ctx.db, op, ctx.origin, now, call.deviceId, call.refused);
      throw call.refused;
    }
    device = call;
  }
  const principal: OutsidePrincipal | DevicePrincipal = device
    ? device.principal
    : (given as OutsidePrincipal);
  // A call made by a pack's tool: what the tool may do comes from its installed manifest. A tool
  // that is not installed, not shipped or not open to this caller can make no call at all, and a
  // tool does not start another tool.
  const tool = ctx.tool
    ? await loadOpenTool(ctx.db.query, ctx.tool.extension, ctx.tool.tool)
    : null;
  if (ctx.tool && (!tool?.audiences.includes(principal.kind) || isHostTool(op))) {
    throw new UnknownOperationError(op.name);
  }
  // An operation kept to a person (`actors`, as on the staff path) is not a tool's to call for
  // its caller: a pack's tool is the extension acting (ending subscriptions, deleting an account).
  if (ctx.tool && op.actors && !op.actors.includes("extension")) {
    throw new ForbiddenError(`${op.name} is for a person, not a pack's tool`, {
      operation: op.name,
      rule: "actor",
      allowed: op.actors,
    });
  }
  // Counted once the call is one this caller may make at all, and before any work is done for it.
  // A tool's own calls are part of the one call that started the tool.
  if (!ctx.tool) await checkOutsideRateLimit(ctx.rateLimit, principal, op.name);
  // And on an operation open to the public (ADR 0940): per client address for floods (a
  // customer too; never an enrolled device, limited per device above and the desk origin per
  // address), and tightly per caller on what is costly or guessable. Inside a pack's tool only the
  // per-caller count. Priced again after a race (`retried`), it is not counted twice.
  if (principal.kind !== "device" && !retried) {
    await checkPublicLimit(
      ctx.publicLimits,
      ctx.clientAddress,
      op,
      limitedCaller(principal),
      rawInput,
      { inTool: Boolean(ctx.tool), onDown: limiterDown(ctx, now) },
    );
  }
  // An option only staff may pass is not the customer's or the public's to send (it is not in
  // their contract either).
  const staffKeys = (op.staffInput ?? []).filter(
    (key) =>
      rawInput !== null &&
      typeof rawInput === "object" &&
      (rawInput as Record<string, unknown>)[key] !== undefined,
  );
  if (staffKeys.length) {
    throw new ValidationError(
      `Invalid input for ${op.name}: ${staffKeys.join(", ")} is for staff`,
      {
        field: staffKeys[0],
        rule: "staff_input",
      },
    );
  }
  const parsed = op.input.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(`Invalid input for ${op.name}`, { issues: parsed.error.issues });
  }
  if (ctx.tool && tool) {
    // And only within the extension's own declared permissions, as for any of its calls.
    const grant = checkGrant(ctx.tool.extension, tool.permissions, {
      operation: op.name,
      risk: op.risk,
      object: operationObject(op, parsed.data),
    });
    if (!grant.ok) throw new ForbiddenError(grant.reason, { operation: op.name });
  }
  const actor: OutsideActor = principal.kind;
  // Mutable only by `anonymise` (ADR 0725): an anonymous form's submission names no account.
  let subjectId =
    principal.kind === "customer"
      ? principal.customerId
      : principal.kind === "device"
        ? principal.deviceId
        : principal.kind === "practitioner"
          ? principal.practitionerId
          : null;
  const origin = originSchema.parse(ctx.origin ?? { surface: "client" });
  // `{ $relative: "me" }` in a customer's filter is their own Person. A practitioner's own Person
  // is never one of their clients (ADR 0581), so for them it names no one.
  const me = principal.kind === "customer" ? principal.personId : "";
  const input: unknown = resolveInputFilter(op.name, parsed.data, me, now);
  await refreshSchemaRegistry(ctx.db.query);

  const isRead = op.risk === "read";
  const auditId = newId("audit");
  const base: Omit<OutsideAudit, "gate" | "outcome"> = {
    id: auditId,
    op,
    actor,
    subjectId,
    origin,
    input,
    at: now,
  };
  const auditAloneOutside = async (row: OutsideAudit): Promise<void> => {
    // Failed reads are not written down: a caller with no account could make any number.
    if (isRead) return;
    try {
      await ctx.db.batch([outsideAuditInsert(ctx.db, row)]);
    } catch (error) {
      console.error("failed to write audit row", op.name, errorForLog(error));
    }
  };

  // The gate allows or refuses (ADR 0402). The registry already refuses to load an operation
  // above the risk floor that is open to these callers; this holds even if one got through.
  const decision = evaluateOutsideGate(op.risk, ctx.floor);
  if (decision !== "auto" || !OUTSIDE_RISK_CLASSES.includes(op.risk) || op.alwaysReview) {
    const error = new GateDeniedError(`${op.name} is not available`);
    await auditAloneOutside({ ...base, gate: "deny", outcome: "denied", error });
    throw error;
  }

  const writes: (Compilable | CompiledQuery)[] = [];
  const changes: RecordChange[] = [];
  const activities: Compilable[] = [];
  const staffOnly = (what: string): never => {
    throw new OperationError(
      "internal",
      `${op.name} read ctx.${what}, which a call by a ${actor} caller does not have`,
    );
  };
  const reader = { db: ctx.db.query, principal };
  // What the host itself writes with, on the caller's behalf: the real database and write queue.
  // It is given to the seam's write helpers and to `hostInternal` operations, and to nothing else.
  const checkedBySeam = new Set<RecordChange>();
  const host: HandlerContext = {
    operation: op.name,
    get actor() {
      return staffOnly("actor");
    },
    get pipeline() {
      return staffOnly("pipeline");
    },
    // Record code stamps who wrote a row: the customer account, the practitioner account, or
    // `public`.
    user: { id: subjectId ?? "public", email: "", name: actor, role: "viewer" },
    // The host's own reads while it writes (the row before, a relation's target) are org-wide.
    principal: orgReader(ctx.db.query).principal,
    // Who the write is really for: the lifecycle engine names them as the mover (ADR 0426).
    onBehalfOf: principal,
    origin,
    now,
    auditId,
    db: ctx.db.query,
    floor: ctx.floor ?? {},
    grantedPermissions: [],
    records: recordAccess(orgReader(ctx.db.query)),
    write: (...statements) => {
      writes.push(...statements);
    },
    recordChange: (change) => {
      changes.push(change);
    },
    postActivity: (activity) => {
      const id = newId("activity");
      activities.push(...activityStatements(ctx.db, { userId: null, actor }, now, id, activity));
      return id;
    },
    afterCommit,
  };
  const seam: SeamWriter = {
    reader,
    host,
    widened: tool?.widened,
    mark: (change) => {
      checkedBySeam.add(change);
    },
  };
  const records = recordAccess(reader, {
    create: (object, values, options) => createVisible(seam, object, values, options),
    update: (object, id, values, options) => updateVisible(seam, object, id, values, options),
    delete: (object, id) => deleteVisible(seam, object, id),
  });
  // The caller's own account's sign-in address: read for the verified principal, never for an
  // id from the input, so no handler can learn another account's.
  const signIn =
    principal.kind === "customer"
      ? () => loadCustomerSignIn(ctx.db.query, principal.customerId, principal.personId)
      : undefined;
  // What the operation's own handler gets. Unless the operation is `hostInternal` (core
  // bookkeeping that is not a record, ADR 0413) it has no database and no write queue: it reads
  // and writes records through `ctx.records`, so it cannot read past the seam or write unseen.
  const closed = (what: string): never => {
    throw new OperationError(
      "internal",
      `${op.name} used ctx.${what} on a call by a ${actor} caller: use ctx.records, or mark a ` +
        "core bookkeeping operation hostInternal",
    );
  };
  // Host code keeps the database: a core bookkeeping operation, and the operation the host
  // itself builds to start an extension tool (the tool's own code runs in the sandbox and calls
  // back through this same path).
  const hostTool = isHostTool(op);
  const hostInternal = (op.hostInternal === true && !op.name.startsWith("x.")) || hostTool;
  // What a core bookkeeping operation records with `recordHostChange` is the host's own change
  // (ADR 0428): the seam does not judge it against the caller's scope. What it records with
  // `recordChange` is still checked in full. Never a tool's: a tool starter gets neither, and
  // what the tool's code then writes comes back through this path as the caller's.
  const madeByHost = new Set<RecordChange>();
  // Live topics (ADR 1030): what a live read names, as on a staff call, and who it names.
  const relayed: string[] = [];
  if (op.live && ctx.live) ctx.live.caller = liveCallerOf(principal, origin.sessionId);
  const live = liveHandle({ operation: op.name, live: op.live === true, read: ctx.live, relayed });
  const handlerCtx: HandlerContext = hostInternal
    ? {
        ...pick(host),
        live,
        ...(op.hostInternal === true && !op.name.startsWith("x.")
          ? {
              recordHostChange: (change: RecordChange) => {
                madeByHost.add(change);
                host.recordChange(change);
              },
            }
          : {}),
        ...(hostTool && ctx.extensionHost ? { extensionHost: ctx.extensionHost } : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.integrations
          ? { integrations: ctx.integrations }
          : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.desk
          ? { desk: ctx.desk }
          : {}),
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.personCodes
          ? { personCodes: ctx.personCodes }
          : {}),
        // A screen's pictures (issue #851): only for a device's call, never the public's.
        ...(op.hostInternal === true &&
        !op.name.startsWith("x.") &&
        principal.kind === "device" &&
        ctx.media
          ? { media: ctx.media }
          : {}),
        // The pack tool whose run made this call (ADR 0414), from the runner.
        ...(ctx.tool ? { callingTool: { ...ctx.tool } } : {}),
        // A tool's run counts its calls against the caller's address too (ADR 0940).
        ...(hostTool && ctx.clientAddress ? { clientAddress: ctx.clientAddress } : {}),
        // A code check counts wrong codes per caller (ADR 0940, guesses.ts); once per call, not
        // again when priced again after a race.
        ...(op.hostInternal === true && !op.name.startsWith("x.") && ctx.publicLimits && !retried
          ? guessesFor(op, ctx, principal, rawInput, now)
          : {}),
        // An operation counting only refused calls per address (contact.stop's invalid tokens).
        ...(op.hostInternal === true && ctx.publicLimits && publicLimitOf(op)?.addressCounts
          ? { refused: refusedCounter(op, ctx, now) }
          : {}),
        // The public-write door's runtime, for its own operations only (ADR 0722).
        ...(op.name.startsWith("intake.") && ctx.intake ? { intake: ctx.intake } : {}),
        // The address lookup and who the call is counted as, for its own operations only (ADR 1690).
        ...(op.name.startsWith("address.") && ctx.addresses ? { addresses: ctx.addresses } : {}),
        ...(op.name.startsWith("address.") && ctx.clientAddress
          ? { clientAddress: ctx.clientAddress }
          : {}),
        // An anonymous form (ADR 0725): from now on nothing this call writes names the account.
        ...(principal.kind === "customer"
          ? {
              anonymise: () => {
                subjectId = null;
                base.subjectId = null;
                // A session is the account's too.
                delete (origin as { sessionId?: string }).sessionId;
              },
            }
          : {}),
        get actor() {
          return staffOnly("actor");
        },
        get user() {
          return staffOnly("user");
        },
        get pipeline() {
          return staffOnly("pipeline");
        },
        principal,
        records,
        signIn,
      }
    : {
        operation: op.name,
        get actor() {
          return staffOnly("actor");
        },
        get user() {
          return staffOnly("user");
        },
        get pipeline() {
          return staffOnly("pipeline");
        },
        get db() {
          return closed("db");
        },
        principal,
        origin,
        now,
        auditId,
        floor: ctx.floor ?? {},
        grantedPermissions: [],
        records,
        signIn,
        write: () => closed("write"),
        recordChange: () => closed("recordChange"),
        postActivity: () => closed("postActivity"),
        afterCommit,
        live,
      };

  const fail = async (error: unknown): Promise<never> => {
    const typed = outsideError(error);
    await auditAloneOutside({ ...base, gate: "auto", outcome: "error", error: typed });
    throw typed;
  };

  let result: unknown;
  try {
    result = await op.handler(input, handlerCtx);
    if (isRead && (writes.length || changes.length || activities.length)) {
      throw new OperationError("internal", `${op.name} is a read but queued writes`);
    }
    // The seam has the last word on every record the call would change.
    await assertVisibleWrites(reader, changes, checkedBySeam, madeByHost, (statement) => {
      writes.push(statement);
    });
  } catch (error) {
    return fail(error);
  }

  const deferred = isAfterCommit(result) ? result : null;
  let output: unknown;
  if (!deferred) {
    const checked = op.output.safeParse(result);
    if (!checked.success) return fail(new OperationError("invalid_output", "Internal error"));
    output = checked.data;
  }

  // What records a device's call on the device (last seen, a rotation): the call's own batch.
  const statements: (Compilable | CompiledQuery)[] = [...writes, ...(device?.statements ?? [])];
  const changeRows: { o: string; r: string; a: string; d: string }[] = [];
  const marked: MarkedChange[] = [];
  for (const change of changes) {
    const diff = change.diff ?? diffRecords(change.before, change.after);
    const timeline = timelineActivity(op.name, change, diff);
    if (timeline) host.postActivity(timeline);
    changeRows.push({ o: change.object, r: change.id, a: change.action, d: JSON.stringify(diff) });
    marked.push(markedChange(change, diff));
  }
  // A customer's own writes are theirs; the public's, an unauthenticated buyer's (ADR 0590). A
  // practitioner's carry the public's standing, the weakest (ADR 0581): no customer's own say.
  if (!isRead && marked.length) {
    statements.push(
      ...(await markStatements(
        ctx.db.query,
        marked,
        principal.kind === "customer" ? "customer" : "public",
        subjectId,
        now,
      )),
      ...signalStatements({ db: ctx.db.query }, changes, {
        standing: principal.kind === "customer" ? "customer" : "public",
        bulk: false,
        now,
      }),
      ...(await tallyStatements(ctx.db.query, changes, { bulk: false, now })),
    );
  }
  statements.push(...activities);
  const embedding =
    isRead || SELF_ENQUEUEING.has(op.name) || (ctx.events && ctx.embedViaEvents)
      ? null
      : embeddingQueueStatement(ctx.db.query, changes, now);
  if (embedding) statements.push(embedding);
  if (!isRead) statements.push(...contentGenerationWrites(changes, now));

  if (!isRead) {
    const summary =
      op.auditSummary && !deferred
        ? op.auditSummary(output, input)
        : defaultSummary(output, changes);
    statements.push(
      outsideAuditInsert(ctx.db, { ...base, gate: "auto", outcome: "ok", result: summary ?? null }),
      ...auditChangeInserts(ctx.db, auditId, now, changeRows),
    );
  }

  let events: AutomationQueueMessage[] = [];
  if (ctx.events && changes.length) {
    const eventOrigin = eventOriginOf({
      actor,
      userId: subjectId ?? "",
      origin,
      operation: op.name,
      auditId,
      bulk: false,
    });
    events = recordEventMessages(auditId, now, eventOrigin, changes);
    statements.push(...ctx.events.statements(ctx.db, events, now));
  }
  if (!isRead && ctx.inBatch) {
    statements.push(...ctx.inBatch({ kind: "applied", output, deferred: Boolean(deferred) }));
  }
  // Its live topics, a notice each in this batch, as on a staff call (stage 74).
  const topics = isRead ? [] : announcedTopics(changes, relayed, false);
  if (topics.length && ctx.events?.announce) statements.push(...ctx.events.announce(topics));

  if (statements.length) {
    try {
      await ctx.db.batch(statements);
    } catch (error) {
      // An automatic discount's last use taken a moment before (ADR 0693): priced again once.
      if (isDealTaken(error) && !retried) return invokeOutside(op, rawInput, ctx, true);
      // A race the database decided: the operation may read again and say what happened, as on
      // a staff call (stage 29: two first answers from one new address at once).
      if (op.explainFailure) {
        const explained = await op
          .explainFailure(toOperationError(error), input, handlerCtx)
          .catch(() => null);
        if (explained) return fail(explained);
      }
      return fail(error);
    }
  }
  if (isRead) await countOutsideRead(ctx.db, op, actor, subjectId, now);

  if (statements.length && ctx.onCommitted) {
    try {
      ctx.onCommitted({
        operation: op.name,
        changes: changes.map(({ object, id, action }) => ({ object, id, action })),
        embeddingsQueued: Boolean(embedding),
        topics,
      });
    } catch (error) {
      console.error("post-commit hook failed", op.name, errorForLog(error));
    }
  }
  if (events.length) ctx.events?.committed?.(events);

  if (deferred) {
    let late: unknown;
    try {
      late = await runAfterCommit(deferred);
    } catch (error) {
      throw outsideError(error);
    }
    const checked = op.output.safeParse(late);
    if (!checked.success) throw new OperationError("invalid_output", "Internal error");
    output = checked.data;
  }
  return output as OperationOutput<O>;
}

/** Counts one successful read by a customer or the public (ADR 0090). Never throws. */
async function countOutsideRead(
  db: CrmDb,
  op: AnyOperation,
  actor: OutsideActor,
  subjectId: string | null,
  at: string,
): Promise<void> {
  try {
    await db.batch([
      db.query
        .insertInto("core_audit_read_counts")
        .values({
          hour: readCountHour(at),
          actor,
          user_id: subjectId ?? "",
          caller: "",
          operation: op.name,
          count: 1,
          simulated: 0,
          first_at: at,
          last_at: at,
        })
        .onConflict((oc) =>
          oc.columns(["hour", "actor", "user_id", "caller", "operation"]).doUpdateSet((eb) => ({
            count: eb("core_audit_read_counts.count", "+", 1),
            last_at: laterOf(),
          })),
        ),
    ]);
  } catch (error) {
    console.error("failed to count read", op.name, errorForLog(error));
  }
}

/** A recorded change as its marks need it: each field's value after it. */
function markedChange(change: RecordChange, diff: FieldDiff): MarkedChange {
  const after = Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.after]));
  const before = Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.before]));
  return {
    object: change.object,
    id: change.id,
    action: change.action,
    after,
    before,
    marks: change.marks,
  };
}

/**
 * Who stands behind a staff call's writes (ADR 0590): a person's own call, or an AI's or a tool's
 * a human approved; never one only the adjudicator approved (ADR 0204's principal), an AI's own,
 * or the host's (an automation, the system). A tool's and an automation's writes stand as the
 * runner says (`markStanding`): an AI's for an AI's call, an automation authored in the app, or a
 * run that used a model; otherwise the host's, with a person's own given values (`markGiven`).
 */
function staffStanding(ctx: InvocationContext): Standing {
  if (ctx.approval) return ctx.approval.approvedBy === "adjudicator" ? "ai" : "person";
  if (ctx.actor === "human") return "person";
  if (ctx.actor === "assistant" || ctx.actor === "mcp") return "ai";
  // A tool's caller's (the runner says), and an automation's: the host's only for a shipped pack's
  // own automation, an AI's for one authored in the app (ADR 0590, the third review).
  if (ctx.actor === "extension" || ctx.actor === "automation") return ctx.markStanding ?? "host";
  return "host";
}

/**
 * Whether a record write comes from a person's own tool of the record's extension (`humanOnly` or
 * `personApproves`, with a permission, ADR 0513): the tool's call was already a person's act, or
 * waited for a person, so the fields only a person changes are a person's here (ADR 0764: an
 * appointment's coach given to another by `reassignAppointment`).
 */
/**
 * Whether an extension call runs inside a tool a person called themselves, or one a person
 * approved (ADR 0552's `startedByApproval`): never an AI's or an automation's own run.
 */
function personsOwnRun(ctx: InvocationContext): boolean {
  if (ctx.actor !== "extension") return false;
  // A run that stands as an AI's (ADR 0590: it used a model, read outside text through a
  // gatekeeper, or is a runtime extension's, whose code an AI may have written) is never a
  // person's act, whoever called the tool (review of PR #479, S1).
  if (ctx.markStanding === "ai") return false;
  const tool = ctx.extension?.tool;
  if (tool?.calledBy?.actor === "human") return true;
  return tool?.startedByApproval === true && tool.startedBy !== ADJUDICATOR_PRINCIPAL;
}

function writtenByPersonsTool(ctx: { extension?: InvocationContext["extension"] }, input: unknown) {
  const object =
    typeof input === "object" && input !== null ? (input as { object?: unknown }).object : null;
  if (typeof object !== "string") return false;
  return personsTool(ctx, getObject(object)?.extension) !== null;
}
