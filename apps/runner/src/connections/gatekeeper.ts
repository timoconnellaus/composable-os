// Our own gatekeeper interface (stage 73, ADR 1310 decision 17): what a gatekeeper is in the
// connections process. It covers what core's port (`IntegrationRuntime`) needs and no more:
// describe the vendor, connect or provision an account, list and bind resources, open a session
// and call a method, submit, apply and reject an outbound action, answer an inbound request, and
// keep its hooks. Arguments and results are plain data. Where the vendored interface (deleted in
// stage 73 step 9, ADR 1310 decision 29) passed an RPC stub (a `DurableObjectClass`, a
// `ConnectCallback`, a hook initiator), ours passes an id the process looks up, and what a
// gatekeeper keeps it keeps through the context the process hands it: rows in the client's schema
// (core_connection_state, core_connection_action, core_connection_event) and sealed credentials
// (core_connection_secret). A gatekeeper module has no state of its own and imports nothing from
// `cloudflare:workers`.
import type { OutboundDescription } from "@composable-os/core";
import type { HostQueue } from "../integrations/queue.ts";

/** What the vendor says about itself (the catalogue shows the rest). */
export interface VendorDescription {
  displayName: string;
  /** No connect flow: the account is made on `provision` (webhooks, email sending). */
  autoProvisionsAccount: boolean;
}

/** A kind of resource an account offers, as a picker lists it. */
export interface SupportedResource {
  urlPattern: string;
  title: string;
  description?: string;
  grantable?: boolean;
}

/** What binding a resource URL gives: how the host lists it and what agents code against. */
export interface ResourceDescription {
  url: string;
  pattern: string;
  title: string;
  tsType: string;
  bindingName: string;
  hookTsType?: string;
}

/** A JSON key-value store, scoped by the process to one connection and one part of it. */
export interface Store {
  get<T>(key: string): Promise<T | null>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  /** Keys under a prefix, in key order. */
  list<T>(prefix?: string): Promise<[string, T][]>;
}

/** A connection's credentials: sealed with the process's key at rest; plain only here. */
export interface Secrets {
  get(name: string): Promise<string | null>;
  put(name: string, value: string): Promise<void>;
  delete(name: string): Promise<void>;
}

export type ActionStatus = "pending" | "applied" | "rejected";

/** One resource's action journal, in submission order. */
export interface Journal {
  /** Journals a pending action and gives its number. */
  add(body: unknown): Promise<number>;
  get<T>(action: number): Promise<{ status: ActionStatus; body: T } | null>;
  set(action: number, status: ActionStatus, body?: unknown): Promise<void>;
  /** The journal's actions, or only those with `status`. */
  list<T>(status?: ActionStatus): Promise<{ action: number; status: ActionStatus; body: T }[]>;
}

/** A verified inbound event, as a gatekeeper stores it for delivery. */
export interface InboundEvent {
  /** The provider's id for it: a repeat is acknowledged and not stored again. */
  id: string;
  type: string;
  payload: unknown;
}

/** What a gatekeeper reaches about one connection's account. */
export interface AccountContext {
  readonly connectionId: string;
  readonly vendor: string;
  /** The account's own keys (the account record, a staged one during a connect). */
  readonly account: Store;
  readonly secrets: Secrets;
  /** The public base of this vendor's callback paths: `<origin>/gatekeeper/<vendor>`. */
  readonly baseUrl: string;
  /** The deployment's settings a gatekeeper reads (its provider, a test secret). */
  readonly vars: Readonly<Record<string, string | undefined>>;
  /**
   * Tells the host the provider no longer accepts the account's credentials (a refused refresh
   * token): the connection is marked expired until its person reconnects. Absent on a staged
   * account (a connect flow), which has nothing to expire.
   */
  credentialsExpired?(): Promise<void>;
  /**
   * The process's own settings, which a client's environment on a host of many clients does not
   * carry (the fleet's AWS keys for SES). Absent: `vars` are the process's own.
   */
  readonly processVars?: Readonly<Record<string, string | undefined>>;
}

/** What a gatekeeper reaches about one bound resource. */
export interface ResourceContext extends AccountContext {
  readonly resource: ResourceDescription & { key: string };
  /** The resource's own keys (idempotency slots, counters). */
  readonly state: Store;
  readonly journal: Journal;
  /** Tells the host a hook this resource bound fired (the provider says something changed). */
  fireHook(hookId: string): Promise<void>;
  /** Stores a verified event and queues its delivery, in one transaction. */
  storeEvent(event: InboundEvent): Promise<{ duplicate: boolean }>;
  /** The most recent events stored for this resource, newest first. */
  recentEvents(limit: number): Promise<{ id: string; type: string; payload: unknown }[]>;
}

/**
 * What a session's approval queue offers a gatekeeper (ADR 0050, ADR 0111): the host's queue for
 * whoever opened the session. Everything it answers comes from how the host opened it, never from
 * the caller.
 */
export type ApprovalQueue = Pick<
  HostQueue,
  | "authorizeObservation"
  | "submitAction"
  | "bindHook"
  | "contactCheck"
  | "senderDomains"
  | "isHostSignInMail"
  | "hostRoutineMail"
  | "hostPurpose"
  | "callerKeySpace"
  | "isHostAgreementMail"
  | "isHostOrders"
>;

/** A session: the methods a caller may name, each taking and giving plain data. */
export type Session = Record<string, (...args: never[]) => Promise<unknown>>;

/** What a session is opened with. */
export interface SessionContext extends ResourceContext {
  readonly queue: ApprovalQueue;
}

/** How a hook a session bound is kept: its id and what the gatekeeper said to keep. */
export interface HookSpec {
  id: string;
  /** The gatekeeper's own description of what to watch (plain data, its `controller`). */
  controller: unknown;
}

/** A request from a provider or a person's browser at `/gatekeeper/<vendor>/*`. */
export interface InboundRequest {
  url: string;
  method: string;
  /** Lower-case names. */
  headers: Record<string, string>;
  body: Uint8Array;
}

export interface InboundResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** What a gatekeeper's inbound handler reaches: the connections and resources it names. */
export interface InboundContext {
  readonly vendor: string;
  readonly baseUrl: string;
  readonly vars: Readonly<Record<string, string | undefined>>;
  /**
   * Completes a connect flow the host started (`beginConnect`'s `flow`): runs `complete` against
   * the staged account of `connectionId`, once, and gives the handoff the popup goes to.
   */
  stage(
    connectionId: string,
    flow: string,
    complete: (account: AccountContext, mode: "connect" | "reconnect") => Promise<void>,
  ): Promise<{ targetOrigin: string; ticket: string }>;
  /** Whether a connect flow is still open for `flow` (a page's GET), without using it. */
  flowOpen(connectionId: string, flow: string): Promise<boolean>;
  /** The resource bound at `url` (on this vendor), or null. */
  resourceByUrl(url: string): Promise<ResourceContext | null>;
}

/** A connect flow as the host hands it to `beginConnect`. */
export interface ConnectFlow {
  token: string;
  mode: "connect" | "reconnect";
  /**
   * The `state` to send to a provider that calls back at the deployment's address, from the
   * gatekeeper's own (`inner`: URL-safe, at most 400 characters). On a host of many clients it
   * comes back named for the client and MACed (ADR 1600), and the host's door gives the
   * gatekeeper's `inbound` its own state back; on a host of one business it is `inner` itself.
   */
  state(inner: string): Promise<string>;
}

/** A gatekeeper in the connections process. */
export interface Gatekeeper {
  readonly vendor: string;
  describe(): VendorDescription;
  /**
   * Whether the deployment can offer it (its provider's settings are there); offered whenever
   * left out. `vars` are the client's; `processVars` the process's own, which hold the operator's
   * provider app on a host of many clients (ADR 1600).
   */
  offered?(
    vars: Readonly<Record<string, string | undefined>>,
    processVars?: Readonly<Record<string, string | undefined>>,
  ): boolean;
  /** The TypeScript declarations agents code against. */
  types(): string;
  /**
   * Starts a connect (or reconnect) flow: the provider's page. `flow` is a one-time token the
   * host keeps the hash of; the gatekeeper's callback hands it back to `InboundContext.stage`.
   * A state sent to a provider that calls back goes through `flow.state` first.
   */
  beginConnect?(account: AccountContext, flow: ConnectFlow): Promise<{ url: string }>;
  /** Makes an auto-provisioned account (no OAuth). */
  provision?(account: AccountContext): Promise<void>;
  /** The connected account's label, or null when it is not connected. */
  describeAccount(account: AccountContext): Promise<{ label: string | null }>;
  /** Forgets (and tells the provider to forget) the account's credentials. Best effort. */
  revoke(account: AccountContext): Promise<void>;
  supportedResources(account: AccountContext): Promise<SupportedResource[]>;
  /** Checks a resource URL against the account and describes it, or throws. */
  bind(account: AccountContext, url: string): Promise<ResourceDescription>;
  /** A resource's session for one caller. */
  session(context: SessionContext): Session;
  /** Applies an approved action. `links`: a stoppable email's stop links (ADR 0678). */
  apply(
    context: ResourceContext,
    action: number,
    options: { links?: Record<string, string> },
  ): Promise<void>;
  reject(context: ResourceContext, action: number): Promise<{ restart?: boolean } | undefined>;
  /**
   * The books' ref an applied accounting write named (ADR 0882), or null: the host's accounting
   * call records it at once and needs no second call to the books to find it.
   */
  appliedRef?(context: ResourceContext, action: number): Promise<string | null>;
  /**
   * The `configure` methods that only read (a picker's lookups): the ones connection.configureRead
   * may call. Any other method saves something and goes through connection.configure, a write.
   * Name a method here only if it changes nothing and returns no secret.
   */
  configureReads?: readonly string[];
  /** A resource picker's call (Settings, Integrations). */
  configure?(
    account: AccountContext,
    pattern: string,
    method: string,
    args: unknown[],
  ): Promise<unknown>;
  /** Starts delivering what a bound hook watches; `disableHook` stops it. */
  enableHook?(context: ResourceContext, hook: HookSpec): Promise<void>;
  disableHook?(context: ResourceContext, hook: HookSpec): Promise<void>;
  /** Answers a request at `/gatekeeper/<vendor>/*` (a connect page, a provider's push). */
  inbound?(context: InboundContext, request: InboundRequest): Promise<InboundResponse>;
}

/** What `submitAction` is told, as our interface names it. */
export type ActionDescription = OutboundDescription;

/** An HTML answer with the headers every gatekeeper page carries. */
export function htmlAnswer(body: string, status = 200): InboundResponse {
  return {
    status,
    body,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  };
}

/** A JSON answer. */
export function jsonAnswer(value: unknown, status = 200): InboundResponse {
  return {
    status,
    body: JSON.stringify(value),
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  };
}
