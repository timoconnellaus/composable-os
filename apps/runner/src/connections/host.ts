// One connection in the connections process (stage 73 step 2, ADR 1310 decision 17): what the
// integration host Durable Object (`../integrations/host.ts`, ADR 0050, ADR 0110) did for one
// connection, over rows in the client's schema and gatekeeper modules of our own interface
// (`gatekeeper.ts`). The process takes the connection's lock before it makes one (lock.ts), so one
// connection's calls never interleave.
//
// It keeps, in core_connection_state (part, key):
// - `meta`: the connection's meta (from the mirror row at first use), a connect flow waiting for
//   its ticket (`connect`), the staged handoff (`staged`), sync state (`sync`);
// - `account` and `staged-account`: the gatekeeper's account record, and the one a connect flow
//   made until its ticket is redeemed (credentials beside them in core_connection_secret, under
//   `account:` and `staged:`);
// - `resource`: each bound resource by its key (a hash of the URL), and `r:<key>` the resource's
//   own keys; `hook`: hooks sessions bound.
// The action journal is core_connection_action; inbound events core_connection_event. Wake-ups
// (a staged connect's expiry, sync passes) are one-off jobs on stage 68's queue (deliver.ts).
import {
  ACCOUNTING_HOST_ONLY,
  type ActingUser,
  type BoundResource,
  type ConnectRedeemed,
  type ConnectStart,
  claimRoutineMail,
  claimRoutineText,
  dropStopTokens,
  evaluateGate,
  HOST_MAIL_CONNECTION_ID,
  type IntegrationCaller,
  type IntegrationCallResult,
  invoke,
  keepsBooks,
  loadApprovalPolicy,
  loadRoutineMailSettings,
  mintStopLinks,
  parseFloor,
  ROLES,
  type Role,
  replyToOf,
  revokeBindings,
  SIGN_IN_MAIL_ORIGINS,
  type Stoppable,
  SYNC_BATCH_MAX,
  SYSTEM_USER,
  type SyncConfig,
  type SyncItem,
  settleRoutineMail,
  settleRoutineText,
  sha256Hex,
  siteOriginOf,
  syncedInWindow,
  syncKindOf,
} from "@composable-os/core";
import { cancelWakeUp, setWakeUp } from "@composable-os/core/queue";
import type { CrmDb } from "@composable-os/db";
import { nameCallbackState } from "@composable-os/db/callbacks";
import { clientOf } from "@composable-os/db/client-environment";
import { CompiledQuery } from "kysely";
import { runnerJudge } from "../extensions/ai.ts";
import { isBuiltInHostMail } from "../integrations/host-mail.ts";
import { HostQueue, type QueueCaller, type QueueHost } from "../integrations/queue.ts";
import { adapterFor, type SyncKind } from "../integrations/sync.ts";
import type {
  AccountContext,
  Gatekeeper,
  ResourceContext,
  ResourceDescription,
  Session,
  SessionContext,
} from "./gatekeeper.ts";
import type { SecretKey } from "./seal.ts";
import {
  forgetConnection,
  forgetPart,
  journalOf,
  movePart,
  moveSecrets,
  recentEvents,
  secretStore,
  stateStore,
  storeEvent,
} from "./store.ts";

/** The job kind of a connection's wake-ups (deliver.ts runs it). */
export const WAKE_JOB = "connection-wake";

const STAGE_TTL_MS = 15 * 60_000;
const CATCH_UP_MS = 15 * 60_000;
const BACKFILL_STEP_MS = 1_000;
const SYNC_SOON_MS = 5_000;
const SYNC_PAGE = 25;
const RECONCILE_WINDOW_MS = 7 * 86_400_000;
const SYNC_ERROR_MAX = 500;

interface Meta {
  connectionId: string;
  vendor: string;
  scope: "personal" | "org";
  ownerUserId: string;
  title: string;
  /**
   * The host's built-in mail (ADR 0991): written only by `ensureHostMail`, on the connection
   * `con_host_mail`, which has no row in core_integration_connection.
   */
  builtIn?: true;
}

interface PendingConnect {
  vendor: string;
  userId: string;
  nonceHash: string;
  /** The gatekeeper's flow token's hash: the callback hands it back, once. */
  flowHash: string | null;
  appOrigin: string;
  mode: "connect" | "reconnect";
  startedAt: number;
}

interface Staged {
  vendor: string;
  ticketHash: string;
  expiresAt: number;
  mode: "connect" | "reconnect";
}

interface ResourceRecord extends ResourceDescription {
  key: string;
  vendor: string;
}

interface HookRecord {
  id: string;
  facetKey: string;
  purpose: "sync" | "webhook" | "payments" | "text-events" | "agent";
  title: string;
  description: string;
  enabled: boolean;
  controller: unknown;
}

interface SyncState {
  config: SyncConfig;
  mail?: KindState;
  calendar?: KindState;
}

interface KindState {
  resource: string;
  cursor: string | null;
  since: string;
  backfilled: boolean;
  lastError?: string | null;
  lastRunAt?: string;
  created?: number;
  restricted?: number;
  reconcileFrom?: string;
  deleted?: number;
}

/**
 * The text a failed sync pass keeps; addresses are replaced, so a sync error never holds one an
 * erase could not find (ADR 0019 amendment).
 */
export function syncErrorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text
    .replace(/[^\s"'<>()[\]{},;:]+@[^\s"'<>()[\]{},;:]+\.[^\s"'<>()[\]{},;:]+/g, "[address]")
    .slice(0, SYNC_ERROR_MAX);
}

export function token(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Buffer.from(bytes).toString("base64url");
}

/** Plain JSON for a session's result. */
function toJson(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "function") return "[capability]";
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => toJson(v, depth));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = toJson(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** A method name a caller may name on a session (never `constructor` or a prototype's). */
function isCallableName(method: string): boolean {
  return /^[a-zA-Z][a-zA-Z0-9]{0,60}$/.test(method) && method !== "constructor";
}

/** A user as an operation acts for them (the system user included). */
export async function loadUser(db: CrmDb, id: string): Promise<ActingUser> {
  if (id === SYSTEM_USER.id) return SYSTEM_USER;
  const row = await db.query
    .selectFrom("core_user")
    .select(["id", "email", "name", "role"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new Error(`The user ${id} no longer exists`);
  const role = (ROLES as readonly string[]).includes(row.role) ? (row.role as Role) : "viewer";
  return { id: row.id, email: row.email, name: row.name, role };
}

/** What a connection host is made with: the client's environment and the process's parts. */
export interface HostParts {
  /** The client's environment (its schema as DB). */
  env: Env;
  /** The scope the client's jobs run in (`@composable-os/db/job-scopes`). */
  scope: string;
  key: SecretKey;
  /** The gatekeepers offered here, by vendor. */
  gatekeeper(vendor: string): Gatekeeper;
  /** The public origin for gatekeeper paths (`<origin>/gatekeeper/<vendor>`). */
  origin: string;
  /** The deployment's own environment, as the process was started with it. */
  processEnv?: Env;
  /** A hook fired outside any call: the process runs `hookFired` on the connection, locked. */
  fireHook(connectionId: string, hookId: string): Promise<void>;
}

export class ConnectionHost {
  readonly #parts: HostParts;
  readonly #id: string;
  #metaCache: Meta | null = null;

  constructor(parts: HostParts, connectionId: string) {
    this.#parts = parts;
    this.#id = connectionId;
  }

  get #env(): Env {
    return this.#parts.env;
  }

  get #db(): CrmDb {
    return this.#parts.env.DB;
  }

  #state(part: string) {
    return stateStore(this.#db, this.#id, part);
  }

  // --- State ----------------------------------------------------------------------------------

  async #meta(): Promise<Meta> {
    if (this.#metaCache) return this.#metaCache;
    const store = this.#state("meta");
    const kept = await store.get<Meta>("meta");
    if (kept) {
      this.#metaCache = kept;
      return kept;
    }
    const row = await this.#db.query
      .selectFrom("core_integration_connection")
      .select(["id", "vendor", "scope", "owner_user_id", "title"])
      .where("id", "=", this.#id)
      .executeTakeFirst();
    if (!row) throw new Error(`No connection ${this.#id}`);
    const fresh: Meta = {
      connectionId: row.id,
      vendor: row.vendor,
      scope: row.scope,
      ownerUserId: row.owner_user_id,
      title: row.title,
    };
    await store.put("meta", fresh);
    this.#metaCache = fresh;
    return fresh;
  }

  #vars(): Readonly<Record<string, string | undefined>> {
    return this.#env as unknown as Record<string, string | undefined>;
  }

  #accountContext(vendor: string, staged = false): AccountContext {
    return {
      connectionId: this.#id,
      vendor,
      account: this.#state(staged ? "staged-account" : "account"),
      secrets: secretStore(
        this.#db,
        this.#parts.key,
        this.#parts.scope,
        this.#id,
        staged ? "staged:" : "account:",
      ),
      baseUrl: `${this.#parts.origin}/gatekeeper/${vendor}`,
      vars: this.#vars(),
      ...(staged ? {} : { credentialsExpired: () => this.credentialsChanged("expired") }),
      ...(this.#parts.processEnv
        ? {
            processVars: this.#parts.processEnv as unknown as Record<string, string | undefined>,
          }
        : {}),
    };
  }

  #resourceContext(record: ResourceRecord): ResourceContext {
    const db = this.#db;
    return {
      ...this.#accountContext(record.vendor),
      resource: record,
      state: this.#state(`r:${record.key}`),
      journal: journalOf(db, this.#id, record.key),
      storeEvent: (event) =>
        storeEvent(db, {
          scope: this.#parts.scope,
          connectionId: this.#id,
          resourceKey: record.key,
          vendor: record.vendor,
          event,
        }),
      recentEvents: (limit) => recentEvents(db, this.#id, record.key, limit),
      fireHook: (hookId) => this.#parts.fireHook(this.#id, hookId),
    };
  }

  async #mirror(set: Record<string, unknown>): Promise<void> {
    const columns = Object.keys(set);
    if (!columns.length) return;
    // The columns are this class's own names, never a caller's.
    await this.#db.query.executeQuery(
      CompiledQuery.raw(
        `UPDATE core_integration_connection SET ${columns.map((c) => `${c} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
        [...columns.map((c) => set[c] ?? null), new Date().toISOString(), this.#id],
      ),
    );
  }

  /** Whether the connection's gatekeeper is connected (an account record exists). */
  async #hasAccount(): Promise<boolean> {
    return (await this.#state("account").list()).length > 0 || (await this.#accountMarker());
  }

  async #accountMarker(): Promise<boolean> {
    return (await this.#state("meta").get<boolean>("connected")) === true;
  }

  async #requireAccount(): Promise<AccountContext> {
    const meta = await this.#meta();
    if (!(await this.#hasAccount()))
      throw new Error("This connection has no connected account yet");
    return this.#accountContext(meta.vendor);
  }

  // --- Wake-ups -------------------------------------------------------------------------------

  async #scheduleWake(at: number, onlyIfEarlier = true): Promise<void> {
    if (onlyIfEarlier) {
      const current = await this.#db.query
        .selectFrom("core_jobs")
        .select("due_at")
        .where("kind", "=", WAKE_JOB)
        .where("key", "=", this.#id)
        .where("state", "=", "waiting")
        .executeTakeFirst();
      if (current && Date.parse(String(current.due_at)) <= at) return;
    }
    await setWakeUp(
      this.#db,
      {
        kind: WAKE_JOB,
        key: this.#id,
        at: new Date(at).toISOString(),
        payload: { connectionId: this.#id },
      },
      { clientId: this.#parts.scope },
    );
  }

  // --- Connect --------------------------------------------------------------------------------

  async startConnect(input: {
    vendor: string;
    userId: string;
    appOrigin?: string;
  }): Promise<ConnectStart> {
    const meta = await this.#meta();
    if (input.userId !== meta.ownerUserId)
      throw new Error("Only the connection's owner can connect it");
    if (input.vendor !== meta.vendor) throw new Error("A connection connects its own gatekeeper");
    return this.#begin(input.vendor, input.userId, input.appOrigin, "connect");
  }

  async #begin(
    vendor: string,
    userId: string,
    appOrigin: string | undefined,
    mode: PendingConnect["mode"],
  ): Promise<ConnectStart> {
    const origin = appOrigin ?? this.#env.APP_ORIGIN;
    if (!origin) throw new Error("The host's public origin is unknown (APP_ORIGIN)");
    const gatekeeper = this.#parts.gatekeeper(vendor);
    if (!gatekeeper.beginConnect) throw new Error(`The ${vendor} gatekeeper has no connect flow`);
    const nonce = token();
    const flow = token();
    // A flow started again replaces the one before, and what it staged.
    await this.#dropStaged();
    await this.#state("meta").put("connect", {
      vendor,
      userId,
      nonceHash: await sha256Hex(nonce),
      flowHash: await sha256Hex(flow),
      appOrigin: new URL(origin).origin,
      mode,
      startedAt: Date.now(),
    } satisfies PendingConnect);
    const { url } = await gatekeeper.beginConnect(this.#accountContext(vendor, true), {
      token: flow,
      mode,
      state: (inner) => this.#callbackState(vendor, inner),
    });
    await this.#scheduleWake(Date.now() + STAGE_TTL_MS);
    return { url, nonce };
  }

  /**
   * The state a connect flow sends to a provider (ADR 1600). On a host of many clients the
   * provider's callback arrives at the one address with no client, so the state names this
   * connection's client, MACed with that client's own secret; the client is the one the
   * environment was built for (`clientOf`), never a value a caller gave. A host of one business
   * sends the gatekeeper's own state, as before.
   */
  async #callbackState(vendor: string, inner: string): Promise<string> {
    const client = clientOf(this.#env);
    if (client === null) return inner;
    // The client's own derived secret (ADR 0616): without it the flow does not start.
    const env = this.#env as { CALLBACK_STATE_SECRET?: string };
    return nameCallbackState(
      { CALLBACK_STATE_SECRET: env.CALLBACK_STATE_SECRET },
      { vendor, client, inner },
    );
  }

  /**
   * The gatekeeper's callback (InboundContext.stage): the flow token it was given, once; `complete`
   * fills the staged account. Gives the handoff the popup goes to.
   */
  async stage(
    flow: string,
    complete: (account: AccountContext, mode: "connect" | "reconnect") => Promise<void>,
  ): Promise<{ targetOrigin: string; ticket: string }> {
    const meta = await this.#meta();
    const store = this.#state("meta");
    const pending = await store.get<PendingConnect>("connect");
    if (
      !pending?.flowHash ||
      pending.flowHash !== (await sha256Hex(flow)) ||
      pending.startedAt + STAGE_TTL_MS < Date.now()
    ) {
      throw new Error("No connect flow is waiting for this account");
    }
    // The flow token is single use.
    await store.put("connect", { ...pending, flowHash: null } satisfies PendingConnect);
    await complete(this.#accountContext(pending.vendor, true), pending.mode);
    const ticket = `${meta.connectionId}.${token()}`;
    await store.put("staged", {
      vendor: pending.vendor,
      ticketHash: await sha256Hex(ticket),
      expiresAt: Date.now() + STAGE_TTL_MS,
      mode: pending.mode,
    } satisfies Staged);
    return { targetOrigin: pending.appOrigin, ticket };
  }

  /** Whether `flow` still opens this connection's connect flow (not used, not expired). */
  async flowOpen(flow: string): Promise<boolean> {
    const pending = await this.#state("meta").get<PendingConnect>("connect");
    return Boolean(
      pending?.flowHash &&
        pending.flowHash === (await sha256Hex(flow)) &&
        pending.startedAt + STAGE_TTL_MS >= Date.now(),
    );
  }

  async credentialsChanged(state: "expired" | "restored"): Promise<void> {
    await this.#mirror(
      state === "expired"
        ? { status: "expired", error: "The provider says the credentials expired. Reconnect." }
        : { status: "active", error: null },
    );
    if (state === "expired") {
      const meta = await this.#meta();
      await revokeBindings(
        this.#db,
        { connectionId: meta.connectionId },
        { reason: `${meta.title}'s credentials expired`, by: null },
      );
    } else {
      await this.#resumeSync();
    }
  }

  async redeem(input: { ticket: string; nonce: string; userId: string }): Promise<ConnectRedeemed> {
    const meta = await this.#meta();
    const store = this.#state("meta");
    const pending = await store.get<PendingConnect>("connect");
    const staged = await store.get<Staged>("staged");
    const fail = async (message: string): Promise<never> => {
      await this.#dropStaged();
      throw new Error(message);
    };
    if (!pending || !staged) return fail("No connect flow is waiting. Start again.");
    if (staged.expiresAt < Date.now()) return fail("This connect flow expired. Start again.");
    if (input.userId !== pending.userId)
      return fail("Only the user who started this flow can finish it");
    if ((await sha256Hex(input.nonce)) !== pending.nonceHash)
      return fail("This handoff is not for this window");
    if ((await sha256Hex(input.ticket)) !== staged.ticketHash)
      return fail("Unknown or used ticket");

    await store.delete("connect");
    await store.delete("staged");
    // The staged account becomes the account (a reconnect replaces the expired one).
    await movePart(this.#db, this.#id, "staged-account", "account");
    await moveSecrets(this.#db, this.#id, "staged:", "account:");
    await store.put("connected", true);
    if (staged.mode === "reconnect") await this.#resumeSync();
    let label: string | null = null;
    try {
      label = (
        await this.#parts.gatekeeper(meta.vendor).describeAccount(this.#accountContext(meta.vendor))
      ).label;
    } catch {
      label = null;
    }
    return { accountLabel: label, next: null };
  }

  async #dropStaged(): Promise<void> {
    const store = this.#state("meta");
    await store.delete("connect");
    await store.delete("staged");
    const staged = this.#state("staged-account");
    if ((await staged.list()).length) {
      try {
        const meta = await this.#meta();
        await this.#parts.gatekeeper(meta.vendor).revoke(this.#accountContext(meta.vendor, true));
      } catch (error) {
        console.warn("connections: could not revoke a staged account", errorText(error));
      }
    }
    await forgetPart(this.#db, this.#id, "staged-account");
    await this.#db.query
      .deleteFrom("core_connection_secret")
      .where("connection_id", "=", this.#id)
      .where("name", "like", "staged:%")
      .execute();
  }

  async reconnect(input: { userId: string; appOrigin?: string }): Promise<ConnectStart> {
    const meta = await this.#meta();
    if (input.userId !== meta.ownerUserId) throw new Error("Only the owner can reconnect");
    return this.#begin(meta.vendor, input.userId, input.appOrigin, "reconnect");
  }

  async provision(input: {
    vendor: string;
    userId: string;
  }): Promise<{ accountLabel: string | null }> {
    const meta = await this.#meta();
    if (input.userId !== meta.ownerUserId)
      throw new Error("Only the connection's owner can provision it");
    if (input.vendor !== meta.vendor) throw new Error("A connection provisions its own gatekeeper");
    const gatekeeper = this.#parts.gatekeeper(input.vendor);
    if (!gatekeeper.provision) throw new Error(`The ${input.vendor} gatekeeper is not provisioned`);
    const account = this.#accountContext(input.vendor);
    await gatekeeper.provision(account);
    await this.#state("meta").put("connected", true);
    return { accountLabel: (await gatekeeper.describeAccount(account)).label };
  }

  /**
   * The host's built-in mail (ADR 0991), kept to `address` (`no-reply@<the client's first verified
   * sender domain>`), or with no sender while there is none. Only the process's `hostMail` calls
   * it, on the connection `con_host_mail`, with an address it made from the client's own
   * environment. The account is email-send's, as an admin's Email sending connection's is, and the
   * sender is bound as `connection.bindResource` binds one, so its domain is checked against the
   * client's verified ones. A sender no longer wanted stays bound: an action waiting for approval
   * keeps its resource, and the gatekeeper refuses it at apply once its domain is not verified.
   */
  async ensureHostMail(address: string | null): Promise<{ resource: string } | null> {
    if (this.#id !== HOST_MAIL_CONNECTION_ID) {
      throw new Error("Only the host's built-in mail connection keeps the host's mail");
    }
    const store = this.#state("meta");
    let meta = await store.get<Meta>("meta");
    if (meta && !meta.builtIn) throw new Error("This connection is not the host's built-in mail");
    // A client that never had a sender gets no state at all.
    if (!meta && !address) return null;
    if (!meta) {
      meta = {
        connectionId: HOST_MAIL_CONNECTION_ID,
        vendor: "email-send",
        scope: "org",
        ownerUserId: SYSTEM_USER.id,
        title: "Your host's mail",
        builtIn: true,
      };
      await store.put("meta", meta);
      this.#metaCache = meta;
    }
    if (!address) return null;
    if (!(await this.#accountMarker())) await store.put("connected", true);
    const bound = await this.bindResource(`email-send://sender/${encodeURIComponent(address)}`);
    return { resource: bound.key };
  }

  async disconnect(): Promise<void> {
    const meta = await this.#meta();
    const gatekeeper = this.#parts.gatekeeper(meta.vendor);
    await this.#state("meta").delete("sync");
    for (const [, hook] of await this.#state("hook").list<HookRecord>()) {
      await this.#dropHook(hook);
    }
    try {
      await gatekeeper.revoke(this.#accountContext(meta.vendor));
    } catch (error) {
      console.warn("connections: revoke failed", errorText(error));
    }
    await this.#dropStaged();
    await cancelWakeUp(this.#db, WAKE_JOB, this.#id);
    // Its rows go; events still waiting for delivery stay until they are delivered.
    await forgetConnection(this.#db, this.#id);
    this.#metaCache = null;
  }

  // --- Resources ------------------------------------------------------------------------------

  async #record(key: string): Promise<ResourceRecord> {
    const record = await this.#state("resource").get<ResourceRecord>(key);
    if (!record) throw new Error(`No resource ${key} on this connection`);
    return record;
  }

  /** A bound resource's context (an inbound request that names it). */
  async resourceContext(key: string): Promise<ResourceContext> {
    return this.#resourceContext(await this.#record(key));
  }

  #bound(r: ResourceRecord): BoundResource {
    return {
      key: r.key,
      url: r.url,
      pattern: r.pattern,
      title: r.title,
      tsType: r.tsType,
      bindingName: r.bindingName,
      ...(r.hookTsType ? { hookTsType: r.hookTsType } : {}),
    };
  }

  async bindResource(url: string): Promise<BoundResource> {
    const meta = await this.#meta();
    const key = (await sha256Hex(url)).slice(0, 16);
    const store = this.#state("resource");
    const existing = await store.get<ResourceRecord>(key);
    if (existing) return this.#bound(existing);
    const account = await this.#requireAccount();
    const d = await this.#parts.gatekeeper(meta.vendor).bind(account, url);
    const record: ResourceRecord = { ...d, key, vendor: meta.vendor };
    await store.put(key, record);
    return this.#bound(record);
  }

  async unbindResource(key: string): Promise<void> {
    for (const [, hook] of await this.#state("hook").list<HookRecord>()) {
      if (hook.facetKey === key) await this.#dropHook(hook);
    }
    await this.#state("resource").delete(key);
    await forgetPart(this.#db, this.#id, `r:${key}`);
    const sync = await this.#state("meta").get<SyncState>("sync");
    if (sync && (sync.config.mail === key || sync.config.calendar === key)) {
      await this.setSync({
        ...sync.config,
        mail: sync.config.mail === key ? null : sync.config.mail,
        calendar: sync.config.calendar === key ? null : sync.config.calendar,
      });
    }
  }

  async supportedResources(): Promise<
    {
      urlPattern: string;
      title: string;
      description: string;
      grantable: boolean;
      vendor: string;
      reads: string[];
    }[]
  > {
    const meta = await this.#meta();
    const account = await this.#requireAccount();
    const gatekeeper = this.#parts.gatekeeper(meta.vendor);
    const list = await gatekeeper.supportedResources(account);
    return list.map((r) => ({
      urlPattern: r.urlPattern,
      title: r.title,
      description: r.description ?? "",
      grantable: r.grantable !== false,
      vendor: meta.vendor,
      reads: [...(gatekeeper.configureReads ?? [])],
    }));
  }

  /**
   * A configurator method. With `readsOnly` (connection.configureRead, a read that no floor holds
   * and no audit row records), only one the gatekeeper names in `configureReads`: a method that
   * saves something is refused here, before the gatekeeper is called.
   */
  async configure(
    pattern: string,
    method: string,
    args: unknown[],
    readsOnly = false,
  ): Promise<unknown> {
    const meta = await this.#meta();
    if (!isCallableName(method)) throw new Error("Not a configurator method");
    const gatekeeper = this.#parts.gatekeeper(meta.vendor);
    if (!gatekeeper.configure) throw new Error(`The ${meta.vendor} gatekeeper has no configurator`);
    if (readsOnly && !(gatekeeper.configureReads ?? []).includes(method)) {
      throw new Error(
        `${method} is not a method that only reads: call it through connection.configure`,
      );
    }
    return toJson(await gatekeeper.configure(await this.#requireAccount(), pattern, method, args));
  }

  async types(key: string): Promise<string> {
    const record = await this.#record(key);
    return this.#parts.gatekeeper(record.vendor).types();
  }

  // --- Sessions -------------------------------------------------------------------------------

  #queueHost(meta: Meta, record: ResourceRecord): QueueHost {
    return {
      env: this.#env,
      connectionId: meta.connectionId,
      connectionTitle: meta.title,
      vendor: record.vendor,
      ownerUserId: meta.ownerUserId,
      facetKey: record.key,
      resourceTitle: record.title,
      builtInHostMail: isBuiltInHostMail(this.#env, meta),
      apply: (facetKey, action, stoppable) => this.applyOutbound(facetKey, action, stoppable),
      appliedRef: async (facetKey, action) => {
        const bound = await this.#record(facetKey);
        const gatekeeper = this.#parts.gatekeeper(bound.vendor);
        return (await gatekeeper.appliedRef?.(this.#resourceContext(bound), action)) ?? null;
      },
      reject: async (facetKey, action) => {
        await this.rejectOutbound(facetKey, action);
      },
      // The hook's description is plain data: kept as the hook's row, enabled below.
      stashController: async (controller) => {
        const id = token();
        await this.#state("hook").put(id, {
          id,
          facetKey: record.key,
          purpose: "agent",
          title: "",
          description: "",
          enabled: false,
          controller: controller ?? null,
        } satisfies HookRecord);
        return id;
      },
      enableHook: (id, facetKey, purpose, d) => this.#enableHook(id, facetKey, purpose, d),
      recordAgentHook: async (id, facetKey, d) => {
        const store = this.#state("hook");
        const hook = await store.get<HookRecord>(id);
        await store.put(id, {
          id,
          facetKey,
          purpose: "agent",
          ...d,
          enabled: false,
          controller: hook?.controller ?? null,
        } satisfies HookRecord);
      },
    };
  }

  /** The host-only rule (stage 61, ADR 0881): books are opened by the accounting call only. */
  #assertBooksCaller(meta: Meta, record: ResourceRecord, caller: QueueCaller | null): void {
    const books = keepsBooks(meta.vendor) || keepsBooks(record.vendor);
    const accounting = caller?.kind === "system" && caller.purpose === "accounting";
    if (books && !accounting) {
      throw new Error(
        `${ACCOUNTING_HOST_ONLY}: the accounting connection is the host's alone; only the accounting sync calls it`,
      );
    }
    if (accounting && !books) throw new Error("The host's accounting call reaches books only");
  }

  async #withSession<T>(
    key: string,
    caller: QueueCaller,
    run: (session: Session, queue: HostQueue) => Promise<T>,
  ): Promise<{ value: T; queue: HostQueue }> {
    const meta = await this.#meta();
    const record = await this.#record(key);
    this.#assertBooksCaller(meta, record, caller);
    const queue = new HostQueue(this.#queueHost(meta, record), caller);
    const context: SessionContext = { ...this.#resourceContext(record), queue };
    const session = this.#parts.gatekeeper(record.vendor).session(context);
    const value = await run(session, queue);
    await queue.settle();
    return { value, queue };
  }

  /** Calls `method` on a session; only the session's own methods can be named. */
  static async invoke(session: Session, method: string, args: unknown[]): Promise<unknown> {
    if (!isCallableName(method) || !Object.hasOwn(session, method)) {
      throw new Error(`No method ${method} on this resource`);
    }
    const fn = session[method] as (...a: unknown[]) => Promise<unknown>;
    return toJson(await fn(...args));
  }

  async call(input: {
    resource: string;
    method: string;
    args: unknown[];
    caller: IntegrationCaller;
  }): Promise<IntegrationCallResult> {
    const meta = await this.#meta();
    if (meta.scope === "personal" && input.caller.userId !== meta.ownerUserId) {
      throw new Error("A personal connection is used only by its owner's actors");
    }
    // The built-in mail sends the host's own mail only (ADR 0991): the system user, from host
    // code. No person, assistant, agent, MCP client, automation or extension: none can name it
    // anyway (it has no connection row), and this holds if one ever could. A person's send would
    // apply at once (people's outbound actions are auto), and nobody set this address up.
    if (meta.builtIn && input.caller.userId !== SYSTEM_USER.id) {
      throw new Error("Your host's mail sends only the host's own mail");
    }
    if (!isCallableName(input.method)) throw new Error("Not a session method");
    const user = await loadUser(this.#db, input.caller.userId);
    const { value, queue } = await this.#withSession(
      input.resource,
      { kind: "actor", caller: input.caller, user },
      (session) => ConnectionHost.invoke(session, input.method, input.args),
    );
    return { value, pending: queue.pending, applied: queue.applied, failed: queue.failed };
  }

  async callAsHost(input: {
    resource: string;
    method: string;
    args: unknown[];
    purpose:
      | "orders"
      | "sign-in"
      | "agreements"
      | "accounting"
      | "phone-check"
      | "person-text"
      | "invoices"
      | "push"
      | "staff-push"
      | "gift-cards"
      | "doors";
    origin?: string;
  }): Promise<IntegrationCallResult> {
    const meta = await this.#meta();
    if (meta.scope !== "org") throw new Error("The host uses org connections only");
    if (!isCallableName(input.method)) throw new Error("Not a session method");
    let caller: QueueCaller;
    if (input.purpose === "sign-in") {
      if (input.method !== "send") throw new Error("Sign-in mail is one send");
      const origin = SIGN_IN_MAIL_ORIGINS.find((o) => o === input.origin);
      if (!origin) throw new Error("Not an origin the host sends sign-in mail for");
      caller = { kind: "system", purpose: "sign-in", origin, user: SYSTEM_USER };
    } else if (input.purpose === "agreements") {
      if (input.method !== "send" && input.method !== "scrubAgreementCopy") {
        throw new Error("Agreements mail is one send, or the scrub of one copy");
      }
      caller = { kind: "system", purpose: "agreements", user: SYSTEM_USER };
    } else if (input.purpose === "invoices") {
      if (input.method !== "send") throw new Error("Invoices mail is one send");
      caller = { kind: "system", purpose: "invoices", user: SYSTEM_USER };
    } else if (input.purpose === "gift-cards") {
      if (input.method !== "send") throw new Error("A gift card's mail is one send");
      caller = { kind: "system", purpose: "gift-cards", user: SYSTEM_USER };
    } else if (input.purpose === "accounting") {
      caller = { kind: "system", purpose: "accounting", user: SYSTEM_USER };
    } else if (input.purpose === "phone-check") {
      if (input.method !== "startCheck" && input.method !== "check") {
        throw new Error("A phone check sends a code or checks one");
      }
      if (meta.vendor !== "text") throw new Error("A phone check goes through the text connection");
      caller = { kind: "system", purpose: "phone-check", user: SYSTEM_USER };
    } else if (input.purpose === "person-text") {
      // A staff member's text to one person (ADR 1320): `text.send` decided it, one send.
      if (input.method !== "sendPerson") throw new Error("A staff member's text is one send");
      if (meta.vendor !== "text") {
        throw new Error("A staff member's text goes through the text connection");
      }
      caller = { kind: "system", purpose: "person-text", user: SYSTEM_USER };
    } else if (input.purpose === "push" || input.purpose === "staff-push") {
      // One alert (ADR 2080): core decided who, what and when. The policy still has its say: a
      // routine one goes only where a routine message needs no person, and a notice to staff
      // unless sending outside is denied altogether. There is no approval to wait for.
      if (input.method !== "send") throw new Error("An alert is one send");
      if (meta.vendor !== "push") throw new Error("An alert goes through the push connection");
      const gate = evaluateGate(
        {
          actor: "automation",
          risk: "outbound",
          outbound: { autoApprovable: false, enabled: false, routine: true },
        },
        await loadApprovalPolicy(this.#db.query),
        parseFloor(this.#env.APPROVAL_FLOOR),
      );
      if (input.purpose === "push" ? gate.decision !== "auto" : gate.decision === "deny") {
        throw new Error("Refused: the approval policy does not let an alert go on its own");
      }
      caller = { kind: "system", purpose: input.purpose, user: SYSTEM_USER };
    } else if (input.purpose === "doors") {
      // The business's own doors (ADR 2500): core decided who may come in, and a person pressed
      // whatever opens one. The deploy-time floor still has its say: denied, no door opens.
      if (meta.vendor !== "doors") throw new Error("A door goes through the doors connection");
      const gate = evaluateGate(
        {
          actor: "human",
          risk: "outbound",
          outbound: { autoApprovable: false, enabled: false, routine: true },
        },
        await loadApprovalPolicy(this.#db.query),
        parseFloor(this.#env.APPROVAL_FLOOR),
      );
      if (gate.decision === "deny") throw new Error("Refused: the approval policy denies it");
      caller = { kind: "system", purpose: "doors", user: SYSTEM_USER };
    } else if (input.purpose === "orders") {
      caller = {
        kind: "system",
        purpose: "orders",
        user: await loadUser(this.#db, meta.ownerUserId),
      };
    } else {
      throw new Error("Not a purpose the host calls for");
    }
    const { value, queue } = await this.#withSession(input.resource, caller, (session) =>
      ConnectionHost.invoke(session, input.method, input.args),
    );
    return {
      value,
      pending: queue.pending,
      applied: queue.applied,
      failed: queue.failed,
      ...(queue.denied.length ? { denied: queue.denied } : {}),
    };
  }

  /** One routine email (ADR 0590): the row's own words, through the routine-mail queue. */
  async sendRoutineMail(input: { id: string; resource: string }): Promise<{
    status: "sent" | "waiting" | "denied" | "failed" | "skipped" | "off" | "stopped";
    pendingActionId?: string;
    error?: string;
  }> {
    const meta = await this.#meta();
    if (meta.scope !== "org") throw new Error("Routine mail goes out from org connections only");
    const db = this.#db.query;
    const gate = evaluateGate(
      {
        actor: "automation",
        risk: "outbound",
        outbound: { autoApprovable: false, enabled: false, routine: true },
      },
      await loadApprovalPolicy(db),
      parseFloor(this.#env.APPROVAL_FLOOR),
    );
    const row = await claimRoutineMail(db, input.id, meta.connectionId, undefined, {
      sendsOnItsOwn: gate.decision === "auto",
    });
    if (!row) return { status: "skipped" };
    if (row === "off" || row === "stopped") return { status: row };
    if (row === "failed") return { status: "failed" };
    const settings = await loadRoutineMailSettings(db);
    const caller: QueueCaller = {
      kind: "system",
      purpose: "routine-mail",
      user: await loadUser(this.#db, meta.ownerUserId),
      routine: {
        id: row.id,
        kind: row.kind,
        routine: row.routine,
        ordinary: row.ordinary,
        heldReason: row.heldReason,
        automationId: row.automationId,
        runId: row.runId,
        extensionId: row.extensionId,
        siteOrigin: siteOriginOf(settings.siteOrigin),
        replyTo: replyToOf(settings.replyTo),
      },
    };
    let queue: HostQueue;
    let receipt: unknown;
    try {
      ({ queue, value: receipt } = await this.#withSession(input.resource, caller, (session) =>
        ConnectionHost.invoke(session, "send", [
          { ...row.message, idempotencyKey: `routine:${row.id}` },
        ]),
      ));
    } catch (error) {
      await settleRoutineMail(db, row.id, { status: "ready", error: errorText(error) });
      throw error;
    }
    const pending = queue.pending[0];
    if (pending) {
      await settleRoutineMail(db, row.id, { status: "waiting", pendingActionId: pending.actionId });
      return { status: "waiting", pendingActionId: pending.actionId };
    }
    const failed = queue.failed[0];
    if (failed) {
      await settleRoutineMail(db, row.id, { status: "failed", error: failed.message });
      return { status: "failed", error: failed.message };
    }
    if (queue.denied.length) {
      await settleRoutineMail(db, row.id, { status: "denied" });
      return { status: "denied" };
    }
    const sent =
      queue.applied.length > 0 || (receipt as { status?: unknown } | null)?.status === "sent";
    if (sent) {
      await settleRoutineMail(db, row.id, { status: "sent" });
      return { status: "sent" };
    }
    return { status: "waiting" };
  }

  /** One routine text (ADR 0672): the row's own words, through the routine-mail queue. */
  async sendRoutineText(input: { id: string; resource: string }): Promise<{
    status:
      | "sent"
      | "waiting"
      | "denied"
      | "failed"
      | "skipped"
      | "off"
      | "stopped"
      | "over_limit"
      | "expired"
      | "held";
    pendingActionId?: string;
    error?: string;
  }> {
    const meta = await this.#meta();
    if (meta.scope !== "org" || meta.vendor !== "text") {
      throw new Error("Routine texts go out through the org text connection only");
    }
    const db = this.#db.query;
    const claimed = await claimRoutineText(db, input.id, meta.connectionId);
    if (!claimed) return { status: "skipped" };
    if (claimed.status !== "send") return { status: claimed.status };
    const row = claimed.row;
    const settings = await loadRoutineMailSettings(db);
    const caller: QueueCaller = {
      kind: "system",
      purpose: "routine-mail",
      user: await loadUser(this.#db, meta.ownerUserId),
      routine: {
        id: row.id,
        kind: row.kind,
        routine: row.routine,
        ordinary: false,
        heldReason: row.heldReason,
        automationId: row.automationId,
        runId: row.runId,
        extensionId: row.extensionId,
        siteOrigin: siteOriginOf(settings.siteOrigin),
        channel: "text",
      },
    };
    let queue: HostQueue;
    let receipt: unknown;
    try {
      ({ queue, value: receipt } = await this.#withSession(input.resource, caller, (session) =>
        ConnectionHost.invoke(session, "send", [
          {
            to: row.to,
            text: row.text,
            business: row.business,
            idempotencyKey: `routine:${row.id}`,
          },
        ]),
      ));
    } catch (error) {
      const message = errorText(error);
      if (/^(Invalid text|Refused)/.test(message)) {
        await settleRoutineText(db, row, { status: "failed", error: message, refund: true });
        return { status: "failed", error: message };
      }
      await settleRoutineText(db, row, { status: "back", error: message });
      throw error;
    }
    const pending = queue.pending[0];
    if (pending) {
      await settleRoutineText(db, row, { status: "waiting", pendingActionId: pending.actionId });
      return { status: "waiting", pendingActionId: pending.actionId };
    }
    const failed = queue.failed[0];
    if (failed) {
      await settleRoutineText(db, row, { status: "failed", error: failed.message });
      return { status: "failed", error: failed.message };
    }
    if (queue.denied.length) {
      await settleRoutineText(db, row, { status: "denied" });
      return { status: "denied" };
    }
    const sent =
      queue.applied.length > 0 || (receipt as { status?: unknown } | null)?.status === "sent";
    if (sent) {
      await settleRoutineText(db, row, { status: "sent" });
      return { status: "sent" };
    }
    const action = (receipt as { id?: unknown } | null)?.id;
    const earlier =
      typeof action === "number"
        ? await db
            .selectFrom("core_pending_action")
            .select("id")
            .where("connection_id", "=", meta.connectionId)
            .where("gk_action", "=", action)
            .where("status", "=", "pending")
            .executeTakeFirst()
        : undefined;
    if (earlier) {
      await settleRoutineText(db, row, { status: "waiting", pendingActionId: earlier.id });
      return { status: "waiting", pendingActionId: earlier.id };
    }
    const error = "an earlier try of this text was turned down or expired";
    await settleRoutineText(db, row, { status: "failed", error });
    return { status: "failed", error };
  }

  // --- Outbound -------------------------------------------------------------------------------

  async applyOutbound(facetKey: string, action: number, stoppable?: Stoppable): Promise<void> {
    const record = await this.#record(facetKey);
    const gatekeeper = this.#parts.gatekeeper(record.vendor);
    const context = this.#resourceContext(record);
    if (!stoppable?.recipients.length) {
      await gatekeeper.apply(context, action, {});
      return;
    }
    // A stoppable email (ADR 0678): each recipient's stop link is made now, as it goes, and taken
    // back if it does not.
    const db = this.#db.query;
    const { links, tokens } = await mintStopLinks(db, stoppable);
    try {
      await gatekeeper.apply(context, action, { links });
    } catch (error) {
      await dropStopTokens(db, tokens);
      throw error;
    }
  }

  async rejectOutbound(
    facetKey: string,
    action: number,
  ): Promise<{ restart?: boolean } | undefined> {
    const record = await this.#record(facetKey);
    const result = await this.#parts
      .gatekeeper(record.vendor)
      .reject(this.#resourceContext(record), action);
    return result && typeof result === "object" ? { restart: Boolean(result.restart) } : undefined;
  }

  // --- Hooks ----------------------------------------------------------------------------------

  async #enableHook(
    id: string,
    facetKey: string,
    purpose: "sync" | "webhook" | "payments" | "text-events",
    d: { title: string; description: string },
  ): Promise<void> {
    const store = this.#state("hook");
    const hook = await store.get<HookRecord>(id);
    if (!hook) throw new Error("The hook is gone");
    const record = await this.#record(facetKey);
    await this.#parts
      .gatekeeper(record.vendor)
      .enableHook?.(this.#resourceContext(record), { id, controller: hook.controller });
    await store.put(id, { ...hook, facetKey, purpose, ...d, enabled: true } satisfies HookRecord);
  }

  /** A hook fired (the provider says something changed): a sync hook asks for a pass soon. */
  async hookFired(hookId: string): Promise<void> {
    const hook = await this.#state("hook").get<HookRecord>(hookId);
    if (!hook?.enabled) return;
    if (hook.purpose === "sync") await this.syncSoon();
  }

  async #dropHook(hook: HookRecord): Promise<void> {
    if (hook.enabled) {
      try {
        const record = await this.#record(hook.facetKey);
        await this.#parts.gatekeeper(record.vendor).disableHook?.(this.#resourceContext(record), {
          id: hook.id,
          controller: hook.controller,
        });
      } catch {}
    }
    await this.#state("hook").delete(hook.id);
  }

  // --- Sync -----------------------------------------------------------------------------------

  async setSync(config: SyncConfig): Promise<void> {
    const meta = await this.#meta();
    const store = this.#state("meta");
    const before = await store.get<SyncState>("sync");
    const days = config.backfillDays ?? 90;
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const state: SyncState = { config };
    for (const kind of ["mail", "calendar"] as const) {
      const key = config[kind];
      if (!key) continue;
      const record = await this.#state("resource").get<ResourceRecord>(key);
      if (
        !record ||
        syncKindOf(meta.vendor, record.url) !== kind ||
        !adapterFor(meta.vendor, kind)
      ) {
        throw new Error(`Resource ${key} cannot sync ${kind}`);
      }
      const prior = before?.[kind];
      state[kind] =
        prior && prior.resource === key
          ? prior
          : { resource: key, cursor: null, since, backfilled: false };
      if (!prior || prior.resource !== key) await this.#subscribeSync(kind, key);
    }
    await store.put("sync", state);
    await this.#mirrorSync(state);
    await this.#scheduleWake(Date.now() + 10);
  }

  async #subscribeSync(kind: SyncKind, key: string): Promise<void> {
    const meta = await this.#meta();
    const adapter = adapterFor(meta.vendor, kind);
    if (!adapter?.subscribe) return;
    const user = await loadUser(this.#db, meta.ownerUserId);
    try {
      await this.#withSession(
        key,
        { kind: "system", purpose: "sync", user },
        (session) => adapter.subscribe?.(session, null) ?? Promise.resolve(),
      );
    } catch (error) {
      // Without push, the periodic catch-up still syncs.
      console.warn("connections: sync could not subscribe to changes", errorText(error));
    }
  }

  async syncSoon(): Promise<void> {
    await this.#scheduleWake(Date.now() + SYNC_SOON_MS, true);
  }

  async #resumeSync(): Promise<void> {
    if (await this.#state("meta").get<SyncState>("sync")) await this.syncSoon();
  }

  async syncNow(): Promise<void> {
    await this.#syncPass();
  }

  /** A wake-up: a staged connect that expired is dropped; a sync pass runs. */
  async wake(): Promise<void> {
    const store = this.#state("meta");
    const staged = await store.get<Staged>("staged");
    if (staged && staged.expiresAt <= Date.now()) await this.#dropStaged();
    const pending = await store.get<PendingConnect>("connect");
    if (pending && pending.startedAt + STAGE_TTL_MS <= Date.now() && !staged) {
      await this.#dropStaged();
    }
    if (await store.get<SyncState>("sync")) await this.#syncPass();
  }

  async #syncPass(): Promise<void> {
    const store = this.#state("meta");
    const state = await store.get<SyncState>("sync");
    if (!state) return;
    const meta = await this.#meta();
    const row = await this.#db.query
      .selectFrom("core_integration_connection")
      .select(["sharing_level", "status"])
      .where("id", "=", meta.connectionId)
      .executeTakeFirst();
    // Expired credentials fail every pull until someone reconnects: no wake-up is left.
    if (!row || row.status === "disconnected" || row.status === "expired") return;
    let owner: Promise<ActingUser> | undefined;
    const user = () => {
      owner ??= loadUser(this.#db, meta.ownerUserId);
      return owner;
    };
    let more = false;
    for (const kind of ["mail", "calendar"] as const) {
      const kindState = state[kind];
      if (!kindState) continue;
      try {
        more = (await this.#pullKind(meta, kind, kindState, row.sharing_level, user)) || more;
        kindState.lastError = null;
      } catch (error) {
        kindState.lastError = syncErrorText(error);
      }
      kindState.lastRunAt = new Date().toISOString();
    }
    await store.put("sync", state);
    await this.#mirrorSync(state);
    await this.#scheduleWake(Date.now() + (more ? BACKFILL_STEP_MS : CATCH_UP_MS), false);
  }

  async #pullKind(
    meta: Meta,
    kind: SyncKind,
    state: KindState,
    sharing: string,
    owner: () => Promise<ActingUser>,
  ): Promise<boolean> {
    const adapter = adapterFor(meta.vendor, kind);
    if (!adapter) return false;
    const user = await owner();
    const { value: result } = await this.#withSession(
      state.resource,
      { kind: "system", purpose: "sync", user },
      (session, queue) =>
        adapter.pull(session, state.cursor, {
          since: state.since,
          now: new Date().toISOString(),
          tracker: queue.tracker,
          limit: SYNC_PAGE,
        }),
    );
    state.restricted = (state.restricted ?? 0) + result.restricted;
    if (sharing !== "none") {
      const judge = runnerJudge(this.#env);
      for (let i = 0; i < result.items.length; i += SYNC_BATCH_MAX) {
        const out = await this.#ingest(meta, user, result.items.slice(i, i + SYNC_BATCH_MAX), {
          judge,
          bodies: result.bodies,
        });
        state.created = (state.created ?? 0) + out.created;
      }
    }
    state.cursor = result.cursor;
    if (!result.more) state.backfilled = true;
    if (!result.more && sharing !== "none") await this.#reconcile(meta, kind, state, user);
    return result.more;
  }

  /** Deletes a provider reports only by no longer listing them, one 7-day window a pass. */
  async #reconcile(meta: Meta, kind: SyncKind, state: KindState, user: ActingUser): Promise<void> {
    const adapter = adapterFor(meta.vendor, kind);
    if (!adapter?.listIds) return;
    const now = Date.now();
    const start = Math.max(Date.parse(state.reconcileFrom ?? state.since), Date.parse(state.since));
    const end = Math.min(start + RECONCILE_WINDOW_MS, now);
    if (end <= start) {
      state.reconcileFrom = state.since;
      return;
    }
    const from = new Date(start);
    const to = new Date(end);
    const { value: listed } = await this.#withSession(
      state.resource,
      { kind: "system", purpose: "sync", user },
      (session) =>
        adapter.listIds?.(session, from, to) ?? Promise.resolve({ ids: [], complete: false }),
    );
    state.reconcileFrom = end >= now ? state.since : to.toISOString();
    if (!listed.complete) return;
    const present = new Set(listed.ids);
    const itemKind = kind === "mail" ? "email" : "meeting";
    const synced = await syncedInWindow(this.#db.query, {
      connectionId: meta.connectionId,
      kind: itemKind,
      from: from.toISOString(),
      to: to.toISOString(),
    });
    const gone = synced.filter((id) => !present.has(id));
    for (let i = 0; i < gone.length; i += SYNC_BATCH_MAX) {
      const out = await this.#ingest(
        meta,
        user,
        gone
          .slice(i, i + SYNC_BATCH_MAX)
          .map((providerId) => ({ kind: itemKind, op: "delete", providerId })),
      );
      state.deleted = (state.deleted ?? 0) + out.deleted;
    }
  }

  async #ingest(
    meta: Meta,
    user: ActingUser,
    items: SyncItem[],
    {
      judge,
      bodies,
    }: { judge?: ReturnType<typeof runnerJudge>; bodies?: Map<string, string> } = {},
  ) {
    const out = await invoke(
      "sync.ingest",
      { connectionId: meta.connectionId, items },
      {
        actor: "automation",
        user,
        origin: { surface: "automation", automationId: `sync:${meta.connectionId}` },
        db: this.#db,
        ...(judge ? { judge } : {}),
      },
    );
    const blobs = this.#env.BLOBS;
    for (const body of out.bodies) {
      const text = bodies?.get(body.externalKey);
      if (text && blobs) await blobs.put(body.key, text);
    }
    if (out.removedBodies.length && blobs) await blobs.delete(out.removedBodies);
    return out;
  }

  async #mirrorSync(state: SyncState): Promise<void> {
    const view = {
      mail: state.config.mail,
      calendar: state.config.calendar,
      backfillDays: state.config.backfillDays ?? 90,
      status: {
        mail: state.mail ? kindView(state.mail) : null,
        calendar: state.calendar ? kindView(state.calendar) : null,
      },
    };
    const last = [state.mail?.lastRunAt, state.calendar?.lastRunAt].filter(Boolean).sort().at(-1);
    await this.#mirror({ sync: JSON.stringify(view), ...(last ? { last_sync_at: last } : {}) });
  }
}

function kindView(s: KindState) {
  return {
    backfilled: s.backfilled,
    since: s.since,
    lastRunAt: s.lastRunAt ?? null,
    lastError: s.lastError ?? null,
    created: s.created ?? 0,
    deleted: s.deleted ?? 0,
    restrictedSkipped: s.restricted ?? 0,
  };
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
