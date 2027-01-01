// defineOperation (ADR 0003, ADR 0016): every operation is defined once with zod schemas, a
// model-facing description, a permission and a risk class. Adapters (server functions now, MCP in
// stage 2, the `codemode:ops` host module in stage 3) are generated from these definitions.

import type { AuditChangeAction, CoreDatabase, CrmDb } from "@composable-os/db";
import type { PermissionsManifest } from "@composable-os/sdk";
import type { Compilable, CompiledQuery, Kysely } from "kysely";
import type { z } from "zod";
import type { AiEnv } from "./ai/client.ts";
import type { VectorStore } from "./ai/vectors.ts";
import type { AgentJobHost } from "./assistant/agent-jobs.ts";
import type { AssistantThreadStore } from "./assistant/threads.ts";
import { type Audience, audienceProblems, audiencesOf, isOpenOutside } from "./audiences.ts";
import type { AutomationHost, EventSink } from "./automations/types.ts";
import type { BuildPreview } from "./build/copy.ts";
import type { CustomerSignIn } from "./customers/accounts.ts";
import type { WidgetCache } from "./dashboards/cache.ts";
import type { DeskHost } from "./devices/devices.ts";
import type { FieldDiff } from "./diff.ts";
import type { ExtensionHost } from "./extensions/host.ts";
import type { GateFloor } from "./gate.ts";
import type { IntakeRuntime } from "./intake/runtime.ts";
import type { BlobStore, IntegrationRuntime } from "./integrations/runtime.ts";
import type { HostMail } from "./invites.ts";
import type { Judge } from "./judge/types.ts";
import type { ModelRunner } from "./models.ts";
import type { VoiceRuntime } from "./operations/voice.ts";
import type { PersonCodeKeys } from "./people-codes/keys.ts";
import {
  ACTORS,
  type ActingUser,
  type Actor,
  type Origin,
  PERMISSIONS,
  type Permission,
  type Principal,
  RISK_CLASSES,
  type RiskClass,
} from "./principals.ts";
import { PUBLIC_LIMIT_TIERS } from "./public-limits.ts";
import type { MediaStore } from "./records/media.ts";
import type { UpdaterRuntime } from "./updates.ts";
import type { RecordAccess } from "./visibility/records.ts";

/** One record touched by an operation, recorded as field diffs in core_audit_changes. */
export interface RecordChange {
  /**
   * What the host filled itself or copied from other records (ADR 0590): their marks are the
   * host's, or their sources'.
   */
  marks?: import("./routine-mail/marks.ts").ChangeMarks | undefined;
  /** Registry object name: `person`, `organisation`, `task`, ... */
  object: string;
  id: string;
  action: AuditChangeAction;
  /** Snapshot before (null/omitted for create). Keys are field-registry names. */
  before?: Record<string, unknown> | null;
  /** Snapshot after (null/omitted for erase). */
  after?: Record<string, unknown> | null;
  /** Precomputed diff; when given, before/after are ignored. */
  diff?: FieldDiff;
  /**
   * For updates that post on the timeline (tracked fields changed): a subject instead of
   * "<Field> changed", the records to post on (default: this one) and display labels for
   * values such as relation ids (ADR 0100).
   */
  timeline?: {
    subject?: string;
    links?: RecordRef[];
    labels?: Record<string, { before: string | null; after: string | null }>;
  };
  /**
   * The owner was set by an assignment rule (ADR 0246): the owner field's diff entry records the
   * rule's name as `assignedBy`.
   */
  assignment?: { field: string; rule: string } | undefined;
  /**
   * A shift's warnings (stage 45, ADR 0622): the write was made with them, not refused. The audit
   * row's summary records them beside the record.
   */
  warnings?: readonly { code: string; account: string | null; message: string }[] | undefined;
  /**
   * A change to a row kept from the whole staff (stage 56, ADR 0830: a note at level `carers` or
   * `sensitive`, before or after): it is no automation event, and no AI actor lists its audit
   * rows. Its diff names fields, never their text (the handler redacts it).
   */
  restricted?: true | undefined;
  /**
   * Things the host's own code says this change was for a Person (stage 187, ADR 2472), beside
   * what the object declares: ids of `HOST_SIGNALS` (journeys/host-signals.ts).
   */
  signals?: readonly { id: string; person: string }[] | undefined;
}

/** A link from an activity or task to a record. */
export interface RecordRef {
  object: string;
  id: string;
}

/** A `system` activity to post on one or more records' timelines. */
export interface SystemActivityInput {
  subject: string;
  body?: string | null;
  /** Typed JSON payload. `kind` names the event, e.g. `field_change`, `job_change`. */
  payload: { kind: string } & Record<string, unknown>;
  links: RecordRef[];
  occurredAt?: string;
}

const AFTER_COMMIT = Symbol("afterCommit");

/** Returned by a handler to compute its output by reading after the writes commit. */
export interface AfterCommit<T> {
  readonly [AFTER_COMMIT]: () => Promise<T>;
}

export function afterCommit<T>(read: () => Promise<T>): AfterCommit<T> {
  return { [AFTER_COMMIT]: read };
}

export function isAfterCommit(value: unknown): value is AfterCommit<unknown> {
  return typeof value === "object" && value !== null && AFTER_COMMIT in value;
}

export function runAfterCommit<T>(value: AfterCommit<T>): Promise<T> {
  return value[AFTER_COMMIT]();
}

/**
 * What a handler receives. Reads run immediately through `db`; writes are queued with `write()`
 * and committed by the pipeline in one batch together with the audit row and any timeline
 * activities, so an operation applies completely or not at all. Queued writes are not visible
 * to reads in the same handler.
 */
/** How many more records state cascades may move (ADR 0841): drawn down by each cascade. */
export interface FollowerBudget {
  left: number;
}

/** A file a person uploaded (stage 28, ADR 0444): its bytes, as the upload route read them. */
export interface MediaUpload {
  readonly bytes: Uint8Array;
}

export interface HandlerContext {
  readonly operation: string;
  /**
   * The staff-side actor and the staff user the call acts for. A customer's or the public's
   * call has neither: reading them there throws, so code written for staff can never run for
   * someone outside the org by mistake. Operations open to them read `principal`.
   */
  readonly actor: Actor;
  readonly user: ActingUser;
  /** Who the call is for: staff, a customer or the public. The visibility seam reads it. */
  readonly principal: Principal;
  /**
   * Set only on the context the host itself writes with during a customer's or the public's call
   * (the seam's write helpers): who that call is for. There `principal` is the org's, because
   * the host's own reads are org-wide, so code that must know who is really acting (who moves a
   * record through its lifecycle, ADR 0426) reads this first.
   */
  readonly onBehalfOf?: Principal | undefined;
  readonly origin: Origin;
  /** The invocation's timestamp (ISO-8601 UTC). Use it for created_at/updated_at. */
  readonly now: string;
  /**
   * Set when the call runs at a carried clock (ADR 1060): `now` is that past instant. Carried by
   * the host into every call and tool run this one makes.
   */
  readonly carriedAt?: string | undefined;
  /**
   * The desk origin's address (ADR 0753), on a staff call or a tool run's, when the deployment has
   * one: where a hand-over page is. Unlike `desk`, it holds no secret, so a tool's run carries it.
   */
  readonly deskOrigin?: string | undefined;
  /** The id of this invocation's audit row (written with the batch, when the call is audited). */
  readonly auditId?: string;
  /** Typed Kysely for reads and for building the statements passed to `write`. */
  readonly db: Kysely<CoreDatabase>;
  /** The deploy-time approval floor (APPROVAL_FLOOR) the gate applied, for display. */
  readonly floor: GateFloor;
  /** What the caller's credential allows (MCP token scopes), when it is limited. */
  readonly grantedPermissions?: readonly Permission[] | undefined;
  /**
   * Permissions a human admin granted the staff account one by one (ADR 0449), read from the
   * account on this call. A check a handler makes itself (approving a refund) asks
   * `holdsPermission(ctx.user, ctx.permissionGrants, …)`.
   */
  readonly permissionGrants?: readonly string[] | undefined;
  /**
   * The objects the staff caller's pack role reaches only on today (ADR 0553), read from the
   * account on this call; absent when it holds no such role. A tool's run carries it on.
   */
  readonly roleToday?: import("./pack-role-today.ts").TodayLimits | undefined;
  /**
   * With `roleToday`: the moment whose local day it holds to (issue #290), the call's own or the
   * one a tool's run carries on from the call that started it.
   */
  readonly roleTodayAt?: string | undefined;
  /**
   * The staff caller's pack role limit to the People they look after (ADR 0889), with the
   * account it is for; absent when it holds no such role. A tool's run carries it on.
   */
  readonly roleLooksAfter?: import("./pack-role-looks-after.ts").LooksAfterLimit | undefined;
  /**
   * The staff caller's pack role reach through the records that name it (ADR 0755), with the
   * account it is for; absent when it holds no such role. A tool's run carries it on.
   */
  readonly roleMine?: import("./pack-role-mine.ts").MineLimit | undefined;
  /** The caller's pack role writes (ADR 1001): record.list holds it in its own query. */
  readonly roleWrites?: import("./pack-role-writes.ts").WritesLimit | undefined;
  /** The caller's reason for the change, when it gave one (MCP). */
  readonly reason?: string | undefined;
  /**
   * Who stands behind what this call writes, when a tool or automation run made it (ADR 0590):
   * carried into a tool it calls, so a tool called by an AI's (or a model-using) run stays an AI's.
   */
  readonly markStanding?: "person" | "customer" | "public" | "default" | "host" | "ai" | undefined;
  /** The values the person who started the run gave it (normal forms), carried on likewise. */
  readonly markGiven?: ReadonlySet<string> | undefined;
  /**
   * Set only while an approved pending action is applied: which action, who approved it (a
   * person's user id, or the adjudicator's principal) and the preview they approved. A publish
   * records its approver and refuses a working copy changed since it was asked for (ADR 0480).
   */
  readonly approval?: Pick<ApplyingApproval, "actionId" | "approvedBy" | "preview"> | undefined;
  /**
   * Records through the visibility seam: what the caller may see and, for a customer, change.
   * On a customer's or the public's call this is the only way to the database: `db`, `write`,
   * `recordChange` and `postActivity` throw there unless the operation is `hostInternal`.
   */
  readonly records: RecordAccess;
  /**
   * Set only on a customer's call: the caller's own account's sign-in address, read by the host
   * for the verified principal's account and nothing else (no input names an account). The only
   * address a client may trust to be the customer's: the one the emailed code verified. `me.get`
   * returns it.
   */
  readonly signIn?: (() => Promise<CustomerSignIn | null>) | undefined;
  /**
   * A read that returned text kept from the whole staff (stage 56, ADR 0830: a `carers` note):
   * this call writes an audit row, a person's included, holding `summary` (ids, never the text),
   * as `auditReads` does for every call of an operation. Absent on a call that is not a staff read.
   */
  readonly auditRead?: ((summary: Record<string, unknown>) => void) | undefined;
  /** Queues statements (Kysely insert/update/delete builders) for the commit batch, in order. */
  write(...statements: (Compilable | CompiledQuery)[]): void;
  /**
   * Runs `fn` once the handler has returned, before the batch commits, to queue writes gathered
   * over the whole call (stage 45, ADR 0624: one notice per person for a bulk write). Absent on a
   * simulated call, whose writes are not committed.
   */
  readonly beforeCommit?: ((fn: () => Promise<void>) => void) | undefined;
  /**
   * Records a touched record for the audit log. For `update`s, changed fields flagged
   * `track: "timeline"` in the field registry also post a system activity on the record.
   */
  recordChange(change: RecordChange): void;
  /**
   * Set only for a `hostInternal` core operation on a customer's or the public's call (ADR 0428):
   * records a change the host itself made for that caller, which the seam does not judge against
   * the caller's scope (an order the host priced and started for a guest). `recordChange` there
   * is still checked in full. Use `recordHostChange(ctx, change)` (below), which falls back to
   * `recordChange` on a staff call.
   */
  readonly recordHostChange?: ((change: RecordChange) => void) | undefined;
  /** Queues a `system` activity linked to `links`. Returns its id. */
  postActivity(activity: SystemActivityInput): string;
  /** Wrap the handler's return value to read the output after the commit (see afterCommit). */
  afterCommit: typeof afterCommit;
  /**
   * Live topics (stage 83, ADR 1030): in an operation declaring `live: true`, `watch` names what
   * its answer read (`watch("programs.session", "person", personId)`, a field the object declares
   * live); the adapter answers with a ticket naming them. Given by the pipeline on every call.
   */
  readonly live?: import("./live/read.ts").LiveHandle | undefined;
  /**
   * Present only while a call is being simulated for the approval queue (a dry run whose writes
   * are discarded). It shows the records the session's earlier pending actions created, changed
   * or deleted, so checks such as link targets accept provisional ids (`per_pending_…`).
   */
  readonly simulation?: SimulationView;
  /**
   * The records state cascades may still move in this call (ADR 0841), when the caller shares one
   * across calls (the minute cron's tick). Absent: the call's own (records/follows.ts).
   */
  readonly followerBudget?: FollowerBudget;
  /**
   * Trusted pipeline access for the approval operations, which re-run queued actions through
   * the pipeline on approval. Other handlers never need it.
   */
  readonly pipeline: PipelineAccess;
  /** The extension runtime, when the adapter provides one (extension.* and x.* operations). */
  readonly extensionHost?: ExtensionHost;
  /** For actor `extension`: the calling extension. */
  readonly extension?: ExtensionCaller;
  /** The integration host, when the adapter provides one (connection.*, integration.*). */
  readonly integrations?: IntegrationRuntime;
  /**
   * The public-write door's runtime (stage 29, ADR 0722): the Turnstile check and the shown-time
   * token, built by the adapter from an env-only secret. On a call from outside the org, given
   * only to the `intake.*` operations' handlers.
   */
  readonly intake?: IntakeRuntime;
  /**
   * The host's address lookup (ADR 1690), given only to the `address.*` operations' handlers.
   * Absent: this host has none, and every address is typed by hand.
   */
  readonly addresses?: import("./addresses/lookup.ts").AddressLookup;
  /**
   * On a customer's or the public's call to a `hostInternal` core operation: the pack tool whose
   * run made the call (ADR 0414), from the runner, never from the input.
   */
  readonly callingTool?: { extension: string; tool: string } | undefined;
  /**
   * On a customer's call to a `hostInternal` core operation: from now on nothing this call writes
   * names the account (ADR 0725, an anonymous form): its audit row, its records' `created_by`, its
   * values' marks and its events say only that a customer made it.
   */
  readonly anonymise?: (() => void) | undefined;
  /** Blob storage (R2) for email bodies, when the adapter provides it. */
  readonly blobs?: BlobStore;
  /** Where media originals are kept (stage 28, ADR 0444), when the adapter provides it. */
  readonly media?: MediaStore;
  /** The bytes a person uploaded, for `media.upload` only: from the request, never the input. */
  readonly upload?: MediaUpload;
  /** Signs and checks a member's picture's addresses (ADR 2102): for the `photo.*` operations. */
  readonly photoLinks?: import("./photos/links.ts").PhotoLinks;
  /** Model roles (ADR 0009), when the adapter has an AI binding. Absent: AI is not configured. */
  readonly models?: ModelRunner;
  /**
   * The judge (ADR 0230). Absent or off (no key): every placement behaves as before stage 11.
   * Ask it only on an explicit action, never on a read path.
   */
  readonly judge?: Judge;
  /**
   * The person's own words, passed by code (the assistant's Durable Object), never by a model:
   * what `authoring.intent` checks an automation against.
   */
  readonly personsWords?: string;
  /**
   * The chat turn this call is part of, passed by code (the assistant's Durable Object), never by
   * a model. `memory.propose` checks a line against the person's words and links it to their
   * message; an assistant call without it (an agent) cannot write memory (ADR 0342).
   */
  readonly assistantTurn?: AssistantTurn;
  /** The dashboard widget result cache (ADR 0057). Absent: the Workers Cache API. */
  readonly widgetCache?: WidgetCache;
  /** The self-updater (ADR 0164), when the adapter provides one (update.*). */
  readonly updater?: UpdaterRuntime;
  /** Record embeddings (ADR 0154). Absent: semantic search is not configured. */
  readonly vectors?: VectorStore;
  /** The AI part of the environment (Bedrock on or not, deploy config, which keys are set). */
  readonly aiEnv?: AiEnv;
  /** Post-commit automation events (ADR 0130), for operations that emit their own (approvals). */
  readonly events?: EventSink;
  /** cos-runner's automation host, for automation.* operations. */
  readonly automationHost?: AutomationHost;
  /** The builder's preview copy (stage 87 step 2), for the build.* operations. */
  readonly buildPreview?: BuildPreview;
  /** The assistant threads (Durable Objects): thread.* operations and erase reach them (ADR 0340). */
  readonly assistantThreads?: AssistantThreadStore;
  /** Speech providers for voice.* operations (ADR 0349). Absent: voice is off. */
  readonly voice?: VoiceRuntime;
  /** The agents' Durable Objects (ADR 0344). Absent: jobs wait in the queue for the cron. */
  readonly agentJobs?: AgentJobHost;
  /** The host's own mail for staff (ADR 0455): the invite notice. Absent: not sent. */
  readonly hostMail?: HostMail;
  /**
   * Desk signing and enrolled devices (stage 44 step 6, stage 51; ADRs 0649 and 0780): the env
   * secret codes and credentials are HMACed under and the desk origin, when the deployment has
   * them; and, on a call the desk origin's own handler makes, that request's cookies. Given to
   * staff operations and to `hostInternal` ones, never to extension code.
   */
  readonly desk?: DeskHost;
  /**
   * The keys of people's check-in codes and PINs (stage 51, ADR 0783). Absent: codes, cards and
   * PINs are refused. On a customer's call only a `hostInternal` core operation gets it.
   */
  readonly personCodes?: PersonCodeKeys;
  /**
   * On a call from outside the org to a core `hostInternal` operation declaring
   * `publicLimit.guesses` (ADR 0940): check before looking at a code, and count a wrong one.
   * Absent on staff calls, and when the adapter keeps no limiter.
   */
  readonly guesses?: import("./guesses.ts").Guesses;
  /**
   * On the operation the host builds to start a pack's tool, called from outside the org: the
   * caller's address key (ADR 0940), handed to the run so the tool's strict calls are counted
   * against the same address. Never an address.
   */
  readonly clientAddress?: import("./public-limits.ts").ClientAddress;
  /**
   * On a call from outside the org to a core `hostInternal` operation declaring
   * `publicLimit.addressCounts: "invalid"` (ADR 0940): counts one refused call (an invalid token)
   * against the client address, and refuses it when the address is over its flood limit.
   */
  readonly refused?: () => Promise<void>;
}

/**
 * Records a change the host itself made, in reviewed core code, for whoever is calling (ADR
 * 0428). On a staff call it is `ctx.recordChange`. On a customer's or the public's call to a
 * `hostInternal` core operation the seam lets it through; anywhere else outside the org there is
 * no such thing, and it fails as `recordChange` does.
 */
export function recordHostChange(ctx: HandlerContext, change: RecordChange): void {
  (ctx.recordHostChange ?? ctx.recordChange)(change);
}

/**
 * `ctx` for the record code when the host writes another record by its own rule, as part of what the
 * caller did: a make-up in place of a cancelled class, a pass's days begun by a booking, an adult's
 * place given back with the child's. The caller may have no say over that record. `only` names it: by
 * its id, or as the one this makes. Any other change made through this context is still the caller's.
 */
export function asHostChange(
  ctx: HandlerContext,
  only: { object: string; id: string } | { object: string; makes: true },
): HandlerContext {
  const theirs = (change: RecordChange) =>
    change.object === only.object &&
    ("id" in only
      ? change.id === only.id && change.action === "update"
      : change.action === "create");
  return Object.create(ctx, {
    recordChange: {
      value: (change: RecordChange) => {
        if (theirs(change)) recordHostChange(ctx, change);
        else ctx.recordChange(change);
      },
    },
  }) as HandlerContext;
}

/** The person's message a chat turn answers. */
export interface AssistantTurn {
  threadId: string;
  messageSeq: number;
  /** The person's words this turn. */
  text: string;
  /** How they came (`text`, `voice`, `dictation`, or from something else: `agent`, `connected`). */
  via?: string;
  /** What the assistant last said to them, for judging a "yes" (ADR 0345). */
  lastReply?: string;
}

/** The extension an `extension`-actor call runs for, and its approved permissions. */
export interface ExtensionCaller {
  id: string;
  permissions: PermissionsManifest;
  /**
   * The tool whose run makes this call, set by the runtime from the installed manifest (never
   * from input): its name, whether only a person may call it, and the permission it declares.
   * A move only named tools may make (ADR 0513), and a holder's terms (ADR 0513), read it.
   */
  tool?: {
    name: string;
    humanOnly: boolean;
    /** A person approves anyone else's call (ADR 0552). */
    personApproves?: boolean;
    /** One permission, or several (any one opens the tool, ADR 0600). */
    permission: string | readonly string[] | null;
    startedBy?: string;
    /** `startedBy` approved another actor's call rather than calling it themselves. */
    startedByApproval?: true;
    /**
     * The staff account the tool was called for, and by which actor (stage 45, ADR 0625): the
     * pipeline's verified caller (a person, or the account an assistant or MCP client acts for;
     * an automation's or another extension's run is its extension's account). The run's own calls
     * act as the extension; an operation that is about the caller (the roster's "my shifts", who
     * may roster) reads this, never the input.
     */
    calledBy?: { account: string; actor: string };
  };
}

/**
 * The calling tool of `extensionId` when it is `humanOnly` with a permission (ADR 0513): the
 * pipeline refused anyone but a person holding that permission when the tool was called, so a
 * write it makes is that person's act. Null otherwise.
 */
export function personsTool(
  ctx: { extension?: ExtensionCaller | undefined; actor?: string },
  extensionId: string | undefined,
): string | null {
  const caller = ctx.extension;
  if (!caller || !extensionId || caller.id !== extensionId) return null;
  const tool = caller.tool;
  return (tool?.humanOnly || tool?.personApproves) && tool.permission ? tool.name : null;
}

/** A record as a session's pending actions would leave it (ADR 0022). */
export interface SimulatedRecord {
  object: string;
  /** Real id, or a provisional id for a pending create. */
  id: string;
  state: "live" | "deleted";
  /** The record as `<object>.get` would return it, when it can be simulated. */
  record: Record<string, unknown> | null;
  /** The pending action that last changed it. */
  actionId: string;
  changeSetId: string;
}

export interface SimulationView {
  record(object: string, id: string): SimulatedRecord | undefined;
  records(): SimulatedRecord[];
}

export interface PipelineAccess {
  readonly crm: CrmDb;
  /**
   * Runs another operation through the full pipeline (gate, audit, one batch) with a different
   * actor, user and origin. Used to apply approved pending actions.
   */
  invoke(name: string, input: unknown, ctx: NestedInvocation): Promise<unknown>;
  /** Looks an operation up by name, as `invoke` would. */
  resolve(name: string): AnyOperation | undefined;
}

export interface NestedInvocation {
  actor: Actor;
  user: ActingUser;
  origin: Origin;
  grantedPermissions?: readonly Permission[] | undefined;
  approval?: ApplyingApproval;
  /** Why the change is wanted; stored on the pending action if the nested call is queued. */
  reason?: string | undefined;
  /**
   * A carried clock (ADR 1060, carried-clock.ts): the past instant the nested call runs at, and
   * every call and tool run it makes. Set by the demo job (`demo.step`) only: any other caller
   * setting one is refused. Absent, the caller's own (a carried clock is kept).
   */
  carriedAt?: string | undefined;
  /**
   * Simulate the nested call (test mode's path): nothing it does is written or queued, and what it
   * would make joins this simulation's overlay. The builder dry-runs its draft with it (ADR 1090).
   */
  simulate?: import("./automations/simulate.ts").TestSimulation | undefined;
}

/** Set when a call is the approved application of a pending action. */
export interface ApplyingApproval {
  actionId: string;
  /** The human who approved it. */
  approvedBy: string;
  /** Provisional ids the action created when it was simulated, in creation order. */
  provisional: readonly { object: string; id: string }[];
  /**
   * The diff preview the human approved. When a field's current value no longer matches the
   * preview's `before`, the record changed meanwhile and the action fails with a conflict.
   */
  preview: readonly { object: string; id: string; action: string; diff: FieldDiff }[];
}

/**
 * A read the builder makes on live just before it replays a change at Publish (stage 87, ADR
 * 1090): the earlier value a reverse puts back. Runs as the person publishing.
 */
export type BuildRead = (operation: string, input: unknown) => Promise<unknown>;

/** What kind of thing a builder change is, as the draft's list and the publish dialog say it. */
export const BUILD_LABELS = ["Record", "Screen", "Menu", "Setting", "Automation"] as const;
export type BuildLabel = (typeof BUILD_LABELS)[number];

/** The call that undoes a published change, or null when there is nothing to undo. */
export interface BuildUndo {
  operation: string;
  input: unknown;
}

/**
 * How a change made by a builder tool is undone once live (ADR 1090 decision 22). `kind` is what
 * the test lists: `record` (computed from the record it made, changed or deleted), `setting` (the
 * earlier value, read at Publish) or `operation` (a named reverse operation).
 */
export interface BuildReverse<In = unknown, Out = unknown> {
  kind: "record" | "setting" | "operation";
  /** The operations a reverse may call: what the test lists beside the tool. */
  operations: readonly string[];
  /** Reads what the change is about to replace, on live, before it is replayed there. */
  earlier?: (input: In, read: BuildRead) => Promise<unknown>;
  /** The call that undoes the change, from its input, its live output and the earlier value. */
  undo: (input: In, output: Out, earlier: unknown) => BuildUndo | null;
}

/**
 * Marks an operation as a builder tool (stage 87, ADR 1090): the builder may call it on the draft,
 * each call recorded as a change, replayed on live at Publish and undone by its reverse.
 */
export interface BuildTool<In = unknown, Out = unknown> {
  label: BuildLabel;
  /** Plain words for the change when the builder writes none ("Business name: Acme"). */
  words: (input: In) => string;
  reverse: BuildReverse<In, Out>;
}

/** MCP metadata (ADR 0021). */
export interface McpOptions {
  /** Default true. False keeps the operation invisible to MCP and uncallable from it. */
  expose?: boolean;
  /**
   * A curated tool: listed as its own MCP tool. Everything else MCP may call is reached through
   * `describe_operations` / `call_operation`. (The spec's `mcp: "curated"` flag.)
   */
  curated?: boolean;
  /** Short human title for the tool. */
  title?: string;
  /** MCP tool annotations; risk class supplies sensible defaults. */
  idempotent?: boolean;
  /**
   * Ask MCP callers for a `reason` even though the operation is bookkeeping (e.g.
   * extension.propose, whose reason goes on the pending action it queues).
   */
  requireReason?: boolean;
  /** The MCP tool name of a curated operation, when not `<object>_<verb>` (e.g. `code`). */
  toolName?: string;
}

export interface OperationDefinition<
  Name extends string,
  In extends z.ZodType,
  Out extends z.ZodType,
> {
  /** `<object>.<verb>`, e.g. `person.create`. */
  name: Name;
  /** Written for a model: what it does, when to use it, and its side effects. */
  description: string;
  input: In;
  output: Out;
  permission: Permission;
  /**
   * Extension tools only (ADR 0436): the permissions the tool declares, `<extension>:<word>`, any
   * one of which opens it (ADR 0600). A staff account given one of that extension's roles may
   * call the tool only when the role lists one of them, or it was granted one that is grantable.
   * Everyone else is held to `permission`, as for any tool.
   */
  packPermissions?: readonly string[];
  /**
   * Those of `packPermissions` the installed extension declares grantable (ADR 0449): a human
   * admin may grant one to a staff account by name, which then may call the tool whatever its
   * role, a pack role included (ADR 0600).
   */
  packGrantable?: readonly string[];
  /**
   * Every one of `packPermissions` is restricted (ADR 0625): the tool is held by admins and by a
   * grant of one of `packGrantable`, never through the account's own role (a member's
   * `records:write`) or a pack role. A runtime extension's tool naming one (refused at install)
   * has no pack permissions and so is an admin's only.
   */
  packRestricted?: boolean;
  /**
   * Extension tools only (ADR 0652): every staff account may call the tool, a pack role included
   * (a cleaner, a coach, the door), with no role or grant naming it. The host operation it calls
   * holds the rule of who may do what. A shipped pack's or the org's own; a person's own.
   */
  packAnyStaff?: boolean;
  risk: RiskClass;
  /**
   * Core operations only, and only ones open to customers or the public: the handler keeps the
   * raw database and write queue (`ctx.db`, `ctx.write`). For account and session bookkeeping
   * that is not a record (sign-in, sign-out, sessions, deleting the account). Every use shows in
   * open-operations.json. Never on an extension tool (ADR 0413).
   */
  hostInternal?: boolean;
  /**
   * Open to customers only from inside a pack's tool they called (ADR 0414): a direct call gets
   * the unknown-operation answer. For the generic record writes (`my.create`, `my.update`),
   * which a customer never calls themselves. Shown in open-operations.json. A staff operation may
   * be tool-only too (stage 45, ADR 0621: the host's staffing operations): reached only from an
   * extension tool's run, never by a person, MCP or the assistant directly, and left out of the
   * HTTP contract.
   */
  toolOnly?: boolean;
  /** A staff `toolOnly` operation that a step of an extension's automation may call too. */
  automationsToo?: true;
  /**
   * Called only by the desk origin's own handler (stage 44 step 6, ADR 0649): a public,
   * `hostInternal` core operation that reads the enrolled device's credential and the desk
   * session's token from the request (`ctx.desk.request`), never from its input. Any other caller
   * (the HTTP surface, the client-app binding) is told no such operation exists, and it is left
   * out of the HTTP contract. Shown in open-operations.json.
   */
  deskOnly?: boolean;
  /**
   * Input keys only staff may pass (stage 32b review): left out of the customer's and the public's
   * contract, and refused from a customer or the public by the pipeline before the handler runs.
   * For an operation open to all three whose input has one staff-only option (a cancel's `now`, a
   * subscription's `holderPersonId`).
   */
  staffInput?: readonly string[];
  /** Actor types allowed to call it at all. Default: every actor. */
  actors?: readonly Actor[];
  /**
   * Who may call it at all: a non-empty subset of `staff`, `customer`, `public` (ADR 0402).
   * Left out, it is staff only. Opening it to `customer` or `public` is a reviewed change: the
   * risk class must be `read` or `write`, and the operation joins open-operations.json.
   */
  audiences?: readonly Audience[];
  /**
   * Open to `public` only: how tightly a call from outside the org is limited per client address
   * (ADR 0940, public-limits.ts). Left out, the default for the risk class: `standard` for a read,
   * `low` for a write. Tighter for anything guessable or costly (a code check, an order start).
   */
  publicLimit?: import("./public-limits.ts").PublicLimit;
  /** For bulk operations: how many records this input touches (the gate's bulk threshold). */
  bulkSize?: (input: z.output<In>) => number;
  /** Extra input keys to redact in the audit log (secrets matching common names always are). */
  redact?: readonly string[];
  /**
   * Input keys left out of the audit row's input only, kept in a pending action for its approver
   * (stage 56): text the change's own diff records where it may (a staff note's), and nowhere
   * where it may not (a note kept from the whole staff, whose diff names the field only).
   */
  auditRedact?: readonly string[];
  /**
   * Keys of the result to redact in the audit log (stage 42): a one-time upload address, a
   * playback token. Set, secret-looking keys of the result are redacted too.
   */
  redactResult?: readonly string[];
  /**
   * The operation only changes approval or connection bookkeeping (opening a change set,
   * revoking a token), never records, so the gate never queues it for review. A `deny` from the
   * policy or floor still applies.
   */
  bookkeeping?: boolean;
  /**
   * The host carrying out a rule a declaration already fixed (a waitlist's promotion, ADR 0520),
   * as the platform's own system step: on a call whose origin is `system`, the gate never queues
   * it for review (a queued system step could not be applied: its user is no one's, and the
   * place it holds would sit). This overrides a `review` from the org's policy and from the deploy
   * floor (APPROVAL_FLOOR) alike: the floor's "never looser" does not hold for these steps. A
   * `deny` from either still applies. The audit row records the decision as `auto` (the shape
   * has no field for why). Any other origin is judged as usual (and the handler should refuse it).
   */
  hostStep?: boolean;
  /**
   * Never queued for approval (stage 65 step 4, ADR 0923): its input may not be stored anywhere,
   * as a pending action would store it whole (a list exported from a booking system, every
   * person in it, the erased included, where an erase does not reach). Where the policy or the
   * deploy floor would make a call wait, it is refused instead, saying why; a `deny` still
   * applies, and nothing of the input is kept (the audit row takes its redactions).
   */
  neverQueued?: true;
  /**
   * Always queue for human review, whatever the actor, preset or floor says (a `deny` still
   * applies). Used where a change must never auto-apply: extension.apply (an extension install
   * or upgrade, including any widening of its permissions, ADR 0041). `true` for every actor,
   * or the actors it applies to.
   */
  alwaysReview?: true | readonly Actor[];
  /**
   * A call waits for review when this says so, from the input and what the database
   * holds now (stage 34, ADR 0691: a staff discount over the limit a human admin set). Asked only
   * when the gate would apply the call at once and it is not the approved application of a
   * pending action. Such a review is the operation's own rule, so the adjudicator never
   * approves it; a `deny` still applies.
   */
  reviewWhen?: (
    input: z.output<In>,
    db: Kysely<CoreDatabase>,
    /** Who is asking, for a limit of their own (credit.give, ADR 2153), and when. */
    caller: { userId: string; now: string },
  ) => Promise<boolean>;
  /**
   * A read that writes an audit row for every successful call, a person's included (stage 44,
   * ADR 0643: who read whose health answers). The row holds `auditSummary`'s result, never the
   * output, so give one that names no value read.
   */
  auditReads?: true;
  /**
   * Its audit rows are for people only (stage 45 step 4b, ADR 0650): what they say (who ticked
   * which step of whose checklist) is a person's to read, so no AI actor lists them (audit.list),
   * as the audited reads' rows.
   */
  auditForPeople?: true;
  /**
   * A read whose answer may go stale on someone's screen (stage 83, ADR 1030): its handler names
   * the topics it read with `ctx.live.watch`, and the HTTP surface answers with a ticket for the
   * live socket. Risk `read` only.
   */
  live?: true;
  /** A small JSON summary of the result for the audit log. Default: touched records or id. */
  auditSummary?: (output: z.output<Out>, input: z.output<In>) => unknown;
  /**
   * The batch failed at commit (a race the database decided, stage 45, ADR 0623): read again and
   * answer what happened instead (the take of an offer someone else took a moment before names
   * who). Return null to keep the error as it is. Reads only; nothing it queues is written.
   */
  explainFailure?: (
    error: import("./errors.ts").OperationError,
    input: z.output<In>,
    ctx: HandlerContext,
  ) => Promise<import("./errors.ts").OperationError | null>;
  /**
   * For a customer's or the public's call that also moves staff's records (a quote accepted moves
   * its job's lines, ADR 1850): when one of them moved a moment before, nothing was written and
   * the call runs again from the start, a few times, rather than asking the customer to. A staff
   * call and a host's own step that say so do the same (calling off a new price, ADR 2481).
   */
  readAgain?: true;
  mcp?: McpOptions;
  /**
   * A builder tool (stage 87, ADR 1090): how its change is labelled, worded and undone once live.
   * Never on an outbound operation, an extension tool or one open outside the staff.
   */
  build?: BuildTool<z.output<In>, z.output<Out>>;
  handler: (
    input: z.output<In>,
    ctx: HandlerContext,
  ) => Promise<z.input<Out> | AfterCommit<z.input<Out>>>;
}

export type Operation<
  Name extends string = string,
  In extends z.ZodType = z.ZodType,
  Out extends z.ZodType = z.ZodType,
> = Readonly<OperationDefinition<Name, In, Out>>;

// biome-ignore lint/suspicious/noExplicitAny: an operation of any input/output shape; handlers are contravariant in their input, so `unknown` would not accept concrete operations.
export type AnyOperation = Operation<string, any, any>;

/** What callers pass (before zod defaults and transforms). */
export type OperationInput<O extends AnyOperation> = z.input<O["input"]>;
/** What callers get back. */
export type OperationOutput<O extends AnyOperation> = z.output<O["output"]>;

const HOST_TOOLS = new WeakSet<object>();

/**
 * Marks the operation the host builds for an extension tool (extensions/tools.ts). Its handler is
 * host code that starts the sandbox, so on a customer's call it keeps the database and the
 * extension host. Only that module calls this; a manifest cannot.
 */
export function markHostTool(op: AnyOperation): void {
  HOST_TOOLS.add(op);
}

export function isHostTool(op: AnyOperation): boolean {
  return HOST_TOOLS.has(op);
}

export const OPERATION_NAME_RE = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/;

/**
 * The operations whose every read is audited (`auditReads`): their audit rows say who read
 * whose health information, so no AI actor lists them (audit.list).
 */
export const AUDITED_READS = new Set<string>();

/** The operations whose audit rows no AI actor lists (`auditForPeople`). */
export const PEOPLE_ONLY_AUDIT = new Set<string>();

/** Defines an operation. Checks the definition is complete; the registry test checks them all. */
export function defineOperation<
  const Name extends string,
  In extends z.ZodType,
  Out extends z.ZodType,
>(definition: OperationDefinition<Name, In, Out>): Operation<Name, In, Out> {
  const problems = operationProblems(definition as unknown as AnyOperation);
  if (problems.length) {
    throw new Error(`Operation ${definition.name}: ${problems.join("; ")}`);
  }
  if (definition.auditReads) AUDITED_READS.add(definition.name);
  if (definition.auditForPeople) PEOPLE_ONLY_AUDIT.add(definition.name);
  return Object.freeze({ ...definition });
}

/** Lists what is missing or malformed in a definition (empty when it is complete). */
export function operationProblems(op: AnyOperation): string[] {
  const problems: string[] = [];
  if (!OPERATION_NAME_RE.test(op.name ?? "")) problems.push("name must be <object>.<verb>");
  if (typeof op.description !== "string" || op.description.trim().length < 20) {
    problems.push("description must explain what it does, when to use it and side effects");
  }
  if (!op.input || typeof op.input.safeParse !== "function") problems.push("input schema missing");
  if (!op.output || typeof op.output.safeParse !== "function") {
    problems.push("output schema missing");
  }
  if (!PERMISSIONS.includes(op.permission)) problems.push("permission missing or unknown");
  if (op.packPermissions !== undefined) {
    const extension = /^x\.([a-z][a-z0-9]{1,29})\./.exec(op.name ?? "")?.[1];
    if (!extension) problems.push("packPermissions is for extension tools only");
    else if (op.packPermissions.some((p) => !p.startsWith(`${extension}:`))) {
      problems.push(`packPermissions are named ${extension}:<word>`);
    }
    if ((op.packGrantable ?? []).some((p) => !op.packPermissions?.includes(p))) {
      problems.push("packGrantable lists packPermissions only");
    }
  } else if (op.packGrantable !== undefined) {
    problems.push("packGrantable needs packPermissions");
  }
  if (op.packAnyStaff !== undefined) {
    if (!/^x\.[a-z][a-z0-9]{1,29}\./.test(op.name ?? "")) {
      problems.push("packAnyStaff is for extension tools only");
    }
    if (op.packPermissions !== undefined || op.packRestricted) {
      problems.push("packAnyStaff names no pack permission");
    }
  }
  if (!RISK_CLASSES.includes(op.risk)) problems.push("risk class missing or unknown");
  if (op.actors && (op.actors.length === 0 || op.actors.some((a) => !ACTORS.includes(a)))) {
    problems.push("actors must list known actor types");
  }
  if (typeof op.handler !== "function") problems.push("handler missing");
  if (op.live !== undefined && (op.live !== true || op.risk !== "read")) {
    problems.push("live is true or left out, and only on a read");
  }
  if (op.neverQueued !== undefined) {
    if (op.neverQueued !== true) problems.push("neverQueued is true or left out");
    if (op.alwaysReview) problems.push("neverQueued and alwaysReview do not go together");
    if (!op.redact?.length) problems.push("neverQueued needs redact: the input it never stores");
  }
  if (op.auditReads !== undefined) {
    if (op.auditReads !== true) problems.push("auditReads is true or left out");
    if (op.risk !== "read") problems.push("auditReads is for reads (every write is audited)");
    if (typeof op.auditSummary !== "function") {
      problems.push("auditReads needs an auditSummary that names no value read");
    }
  }
  problems.push(...audienceProblems(op));
  if (op.hostInternal !== undefined) {
    if (op.hostInternal !== true) problems.push("hostInternal is true or left out");
    if (op.name?.startsWith("x.")) problems.push("an extension tool can never be hostInternal");
    if (!isOpenOutside(op)) {
      problems.push("hostInternal is only for an operation open to customer or public callers");
    }
  }
  if (op.deskOnly !== undefined) {
    if (op.deskOnly !== true) problems.push("deskOnly is true or left out");
    if (op.name?.startsWith("x.")) problems.push("an extension tool cannot be deskOnly");
    const audiences = audiencesOf(op);
    if (audiences.length !== 1 || audiences[0] !== "public") {
      problems.push("deskOnly is for an operation open to the public only");
    }
    if (op.hostInternal !== true) problems.push("deskOnly needs hostInternal");
    if (op.toolOnly) problems.push("deskOnly and toolOnly do not go together");
  }
  if (op.toolOnly !== undefined) {
    if (op.toolOnly !== true) problems.push("toolOnly is true or left out");
    if (op.name?.startsWith("x.")) problems.push("an extension tool cannot be toolOnly");
    const audiences = audiencesOf(op);
    if (!audiences.includes("customer") && !(audiences.length === 1 && audiences[0] === "staff")) {
      problems.push("toolOnly is for an operation open to customer callers, or to staff only");
    }
  }
  if (op.automationsToo && (!op.toolOnly || isOpenOutside(op))) {
    problems.push("automationsToo is for a toolOnly operation of staff's only");
  }
  if (op.publicLimit !== undefined) {
    const limit = op.publicLimit;
    // One that checks a code someone could guess is counted for signed-in customers too.
    if (
      !audiencesOf(op).includes("public") &&
      !(limit.guesses !== undefined && audiencesOf(op).includes("customer"))
    ) {
      problems.push("publicLimit is for an operation open to the public");
    }
    if (!PUBLIC_LIMIT_TIERS.includes(limit.tier)) problems.push("publicLimit.tier is unknown");
    if (limit.group !== undefined && !/^[a-z][a-zA-Z0-9.]{1,60}$/.test(limit.group)) {
      problems.push("publicLimit.group is a name like order.start");
    }
    if (limit.guesses !== undefined || limit.addressCounts !== undefined) {
      if (op.hostInternal !== true || op.name?.startsWith("x.")) {
        problems.push(
          "publicLimit.guesses and addressCounts are for a core hostInternal operation",
        );
      }
    }
    if (limit.addressCounts !== undefined && limit.addressCounts !== "invalid") {
      problems.push('publicLimit.addressCounts is "invalid" or left out');
    }
    const by = limit.perCaller?.by;
    if (by !== undefined && !/^[a-z][a-zA-Z0-9]{0,40}$/.test(by)) {
      problems.push("publicLimit.perCaller.by names an input field");
    }
  }
  if (isOpenOutside(op) && op.alwaysReview) {
    problems.push("an operation open to customer or public callers is never queued for review");
  }
  if (op.build !== undefined) problems.push(...buildToolProblems(op));
  if ((op.risk === "bulk-write" || op.risk === "destructive") && op.name.endsWith("Many")) {
    if (typeof op.bulkSize !== "function") problems.push("batch operations need bulkSize");
  }
  return problems;
}

/** What is wrong with an operation's `build` (a builder tool, ADR 1090 decision 22). */
function buildToolProblems(op: AnyOperation): string[] {
  const build = op.build as BuildTool | undefined;
  if (!build) return [];
  const problems: string[] = [];
  if (op.risk === "outbound") problems.push("an outbound operation is never a builder tool");
  if (op.risk === "read") problems.push("a read is not a builder tool: it records no change");
  if (op.name?.startsWith("x.")) problems.push("an extension tool is not a builder tool");
  if (isOpenOutside(op)) problems.push("a builder tool is open to staff only");
  if (op.actors && !op.actors.includes("assistant")) {
    problems.push("a builder tool must be callable by the builder (actor assistant)");
  }
  if (!BUILD_LABELS.includes(build.label)) problems.push("build.label is unknown");
  if (typeof build.words !== "function") problems.push("build.words is missing");
  const reverse = build.reverse;
  if (!reverse || typeof reverse.undo !== "function") {
    problems.push("a builder tool declares how its change is undone (build.reverse)");
  } else {
    if (!["record", "setting", "operation"].includes(reverse.kind)) {
      problems.push("build.reverse.kind is record, setting or operation");
    }
    if (!reverse.operations?.length) problems.push("build.reverse.operations names its calls");
  }
  return problems;
}
