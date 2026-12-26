// What an adapter supplies for one call through the invocation pipeline (pipeline.ts): a staff
// call's context, and the context of a call from outside the org or from a device.

import type { CrmDb, ReviewSource } from "@composable-os/db";
import type { Compilable, CompiledQuery } from "kysely";
import type { AddressLookup } from "../addresses/lookup.ts";
import type { AiEnv } from "../ai/client.ts";
import type { VectorStore } from "../ai/vectors.ts";
import type { AgentJobHost } from "../assistant/agent-jobs.ts";
import type { GrantGuard } from "../assistant/grants.ts";
import type { AssistantThreadStore } from "../assistant/threads.ts";
import type { TestSimulation } from "../automations/simulate.ts";
import type { AutomationHost, EventSink } from "../automations/types.ts";
import type { BuildPreview } from "../build/copy.ts";
import type { WidgetCache } from "../dashboards/cache.ts";
import type { DeskHost } from "../devices/devices.ts";
import type { PendingApproval } from "../errors.ts";
import type { ExtensionHost } from "../extensions/host.ts";
import type { GateFloor } from "../gate.ts";
import type { IntakeRuntime } from "../intake/runtime.ts";
import type { BlobStore, IntegrationRuntime } from "../integrations/runtime.ts";
import type { HostMail } from "../invites.ts";
import type { Judge } from "../judge/types.ts";
import type { LiveRead } from "../live/read.ts";
import type { ModelRunner } from "../models.ts";
import type {
  AnyOperation,
  ApplyingApproval,
  AssistantTurn,
  ExtensionCaller,
  FollowerBudget,
  MediaUpload,
  RecordChange,
} from "../operation.ts";
import type { VoiceRuntime } from "../operations/voice.ts";
import type { LooksAfterLimit } from "../pack-role-looks-after.ts";
import type { MineLimit } from "../pack-role-mine.ts";
import type { TodayLimits } from "../pack-role-today.ts";
import type { WritesLimit } from "../pack-role-writes.ts";
import type { PersonCodeKeys } from "../people-codes/keys.ts";
import type { PhotoLinks } from "../photos/links.ts";
import type {
  ActingUser,
  Actor,
  DeviceCaller,
  Origin,
  OutsidePrincipal,
  Permission,
} from "../principals.ts";
import type { ClientAddress, PublicLimitBindings } from "../public-limits.ts";
import type { RateLimitBinding } from "../rate-limit.ts";
import type { MediaStore } from "../records/media.ts";
import type { Standing } from "../routine-mail/marks.ts";
import type { UpdaterRuntime } from "../updates.ts";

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
  /** Signs and checks a member's picture's addresses (ADR 2102), from the host's auth secret. */
  photoLinks?: PhotoLinks;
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
  guesses?: import("../guesses.ts").Guesses;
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
   * called by a paired screen: `screen.picture` (issue #851) hands it a slide's pictures. And to
   * the `photo.*` operations (stage 150, ADR 2100), which keep a customer's own.
   */
  media?: MediaStore;
  /** The bytes a customer sent, for `photo.upload` only: from the request, never the input. */
  upload?: MediaUpload;
  /** Signs and checks a member's picture's addresses (ADR 2102): the `photo.*` operations only. */
  photoLinks?: PhotoLinks;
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
