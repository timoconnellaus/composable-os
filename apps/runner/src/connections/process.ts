// The connections process (stage 73 step 2, ADR 1310 decision 17): the only process that holds the
// key that opens connections' credentials, and so the only one that calls a provider with them.
// Web and worker reach it with a local call (transport.ts): a client's scope, a method of core's
// `IntegrationRuntime` port, and its input. For each call it resolves the scope to the client's
// environment (its schema), takes the connection's lock (lock.ts) and runs the call on a
// `ConnectionHost` with the gatekeeper modules offered here. It also answers the requests a
// provider or a person's browser makes at `/gatekeeper/<vendor>/*`, which web passes through
// unchanged, and the worker's wake-ups.
import {
  CATALOGUE,
  HOST_MAIL_CONNECTION_ID,
  HOST_MAIL_NOT_SET_UP,
  type HostMailSender,
  hostMailAddress,
} from "@composable-os/core";
import { servesManyClients } from "@composable-os/db/client-entries";
import { clientOf } from "@composable-os/db/client-environment";
import { scopeEnvironment } from "@composable-os/db/job-scopes";
import { sql } from "kysely";
import { NO_CLIENT_SENDER_DOMAINS } from "../../../../packages/gatekeeper-email-send/src/sender.ts";
import { inClientScope } from "../client-scope.ts";
import { clientSenderDomains } from "../integrations/senders.ts";
import type {
  Gatekeeper,
  InboundContext,
  InboundRequest,
  InboundResponse,
  ResourceContext,
} from "./gatekeeper.ts";
import { ConnectionHost, errorText, type HostParts } from "./host.ts";
import { withConnectionLock } from "./lock.ts";
import type { SecretKey } from "./seal.ts";

/** The request body a provider may send, at most. */
export const INBOUND_MAX_BYTES = 256 * 1024;

export interface ConnectionsProcessOptions {
  /** The deployment's environment, as the process was started with it. */
  env: Env;
  key: SecretKey;
  gatekeepers: readonly Gatekeeper[];
  /** A scope's environment; `scopeEnvironment` when left out (tests give their own). */
  resolve?(scope: string): Promise<Env | null>;
}

/** An inbound request as the local call carries it: the body base64. */
export interface InboundWire {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

/** The methods the process answers, beside core's port. */
type Input = Record<string, unknown> & { connectionId?: string };

export class ConnectionsProcess {
  readonly #options: ConnectionsProcessOptions;
  readonly #gatekeepers: ReadonlyMap<string, Gatekeeper>;

  constructor(options: ConnectionsProcessOptions) {
    this.#options = options;
    this.#gatekeepers = new Map(options.gatekeepers.map((g) => [g.vendor, g]));
  }

  /** Whether `vendor`'s gatekeeper is offered to the client of `env`. */
  #offered(env: Env, vendor: string): boolean {
    const gatekeeper = this.#gatekeepers.get(vendor);
    if (!gatekeeper) return false;
    if (vendor === "fake" || vendor === "accounting-fake") {
      // Development and tests only, never on a host of many clients (ADR 0616). The fake books
      // (stage 61, ADR 1660) go with the fake provider's switch.
      return (
        env.INTEGRATIONS_FAKE_PROVIDER === "true" &&
        clientOf(env) === null &&
        !servesManyClients(this.#options.env)
      );
    }
    // Email sending sends a client's mail only from its own verified sender domains (ADR 0616):
    // a client with none is not offered it.
    if (vendor === "email-send" && clientSenderDomains(env)?.length === 0) return false;
    // Receiving is a local part at the deployment's domain: on a host of many clients it would be
    // every client's, so it is offered on a host of one business only.
    if (vendor === "email") return clientOf(env) === null && !servesManyClients(this.#options.env);
    return (
      gatekeeper.offered?.(
        env as unknown as Record<string, string | undefined>,
        this.#options.env as unknown as Record<string, string | undefined>,
      ) ?? true
    );
  }

  #gatekeeper(env: Env, vendor: string): Gatekeeper {
    const gatekeeper = this.#gatekeepers.get(vendor);
    if (!gatekeeper) throw new Error(`The ${vendor} gatekeeper is not deployed here`);
    if (!this.#offered(env, vendor)) {
      // A client with no verified sender domain is told why, in words it can act on.
      if (vendor === "email-send") throw new Error(NO_CLIENT_SENDER_DOMAINS);
      throw new Error(
        vendor === "fake" || vendor === "accounting-fake"
          ? "The fake provider is turned off"
          : `The ${vendor} gatekeeper is not available on this host yet`,
      );
    }
    return gatekeeper;
  }

  async #env(scope: string): Promise<Env> {
    const env = await (this.#options.resolve ?? ((s) => scopeEnvironment(this.#options.env, s)))(
      scope,
    );
    if (!env) throw new Error("This business is not served now");
    return env;
  }

  #parts(env: Env, scope: string): HostParts {
    const origin = (env.APP_ORIGIN ?? "").replace(/\/+$/, "");
    return {
      env,
      scope,
      key: this.#options.key,
      gatekeeper: (vendor) => this.#gatekeeper(env, vendor),
      origin,
      processEnv: this.#options.env,
      fireHook: (connectionId, hookId) =>
        this.#locked(env, scope, connectionId, (host) => host.hookFired(hookId)),
    };
  }

  async #locked<T>(
    env: Env,
    scope: string,
    connectionId: string,
    run: (host: ConnectionHost) => Promise<T>,
  ): Promise<T> {
    if (typeof connectionId !== "string" || !/^[A-Za-z0-9_:-]{1,100}$/.test(connectionId)) {
      throw new Error("Not a connection id");
    }
    return inClientScope(env, () =>
      withConnectionLock(env.DB, connectionId, () =>
        run(new ConnectionHost(this.#parts(env, scope), connectionId)),
      ),
    );
  }

  /** The vendors offered to the client of `scope`, in the catalogue's order. */
  async availableVendors(scope: string): Promise<string[]> {
    const env = await this.#env(scope);
    return CATALOGUE.filter((entry) => this.#offered(env, entry.vendor)).map((e) => e.vendor);
  }

  /** One call of the local call: `method` of core's port (or the process's own) for `scope`. */
  async handle(scope: string, method: string, raw: unknown): Promise<unknown> {
    if (method === "availableVendors") return this.availableVendors(scope);
    const env = await this.#env(scope);
    const input = (raw && typeof raw === "object" ? raw : {}) as Input;
    if (method === "hostMail") return this.#hostMail(env, scope);
    if (method === "inbound") {
      return this.#inbound(env, scope, String(input.vendor ?? ""), input.request as InboundWire);
    }
    const id = String(input.connectionId ?? "");
    const on = <T>(run: (host: ConnectionHost) => Promise<T>) => this.#locked(env, scope, id, run);
    // biome-ignore lint/suspicious/noExplicitAny: the port's own input, from web or worker over the local call; each host method checks what it is given.
    const i = input as Record<string, any>;
    switch (method) {
      case "startConnect":
        return on((h) =>
          h.startConnect({ vendor: i.vendor, userId: i.userId, appOrigin: i.appOrigin }),
        );
      case "provision":
        return on((h) => h.provision({ vendor: i.vendor, userId: i.userId }));
      case "redeem":
        return on((h) => h.redeem({ ticket: i.ticket, nonce: i.nonce, userId: i.userId }));
      case "reconnect":
        return on((h) => h.reconnect({ userId: i.userId, appOrigin: i.appOrigin }));
      case "disconnect":
        return on((h) => h.disconnect());
      case "bindResource":
        return on((h) => h.bindResource(i.url));
      case "unbindResource":
        return on((h) => h.unbindResource(i.key));
      case "supportedResources":
        return on((h) => h.supportedResources());
      case "configure":
        return on((h) => h.configure(i.pattern, i.method, i.args ?? [], i.readsOnly === true));
      case "call":
        return on((h) =>
          h.call({ resource: i.resource, method: i.method, args: i.args ?? [], caller: i.caller }),
        );
      case "callAsHost":
        return on((h) =>
          h.callAsHost({
            resource: i.resource,
            method: i.method,
            args: i.args ?? [],
            purpose: i.purpose,
            ...(i.origin ? { origin: i.origin } : {}),
          }),
        );
      case "sendRoutineMessage":
        return on((h) => h.sendRoutineMail({ id: i.id, resource: i.resource }));
      case "sendRoutineText":
        return on((h) => h.sendRoutineText({ id: i.id, resource: i.resource }));
      case "types":
        return on((h) => h.types(i.resource));
      case "applyOutbound":
        return on((h) => h.applyOutbound(i.facetKey, i.action, i.stoppable));
      case "rejectOutbound":
        return on((h) => h.rejectOutbound(i.facetKey, i.action));
      case "setSync":
        return on((h) => h.setSync(i.config));
      case "syncNow":
        return on((h) => h.syncNow());
      case "wake":
        return on((h) => h.wake());
      case "credentialsChanged":
        return on((h) => h.credentialsChanged(i.state === "expired" ? "expired" : "restored"));
      default:
        throw new Error(`No connections method ${method}`);
    }
  }

  /**
   * The host's built-in mail on a host of many clients (ADR 0991), made or bound anew to match the
   * client's verified sender domains: the first of them (they come sorted), or none. Null on a
   * host of one business. The domains come from the client's own environment and nothing else.
   */
  async #hostMail(env: Env, scope: string): Promise<HostMailSender | null> {
    const domains = clientSenderDomains(env);
    if (domains === null) return null;
    const domain = domains[0];
    const address = domain ? hostMailAddress(domain) : null;
    const bound = this.#offered(env, "email-send")
      ? await this.#locked(env, scope, HOST_MAIL_CONNECTION_ID, (host) =>
          host.ensureHostMail(address),
        )
      : null;
    if (!address || !bound) return { address: null, resource: null, problem: HOST_MAIL_NOT_SET_UP };
    return { address, resource: bound.resource, problem: null };
  }

  async #inbound(
    env: Env,
    scope: string,
    vendor: string,
    wire: InboundWire,
  ): Promise<InboundResponse> {
    const notFound: InboundResponse = { status: 404, headers: {}, body: "Not found" };
    const gatekeeper = this.#gatekeepers.get(vendor);
    const inbound = gatekeeper?.inbound?.bind(gatekeeper);
    if (!inbound || !this.#offered(env, vendor)) return notFound;
    const body = Buffer.from(String(wire?.body ?? ""), "base64");
    if (body.byteLength > INBOUND_MAX_BYTES) {
      return { status: 413, headers: {}, body: "Too large" };
    }
    const request: InboundRequest = {
      url: String(wire.url),
      method: String(wire.method ?? "GET").toUpperCase(),
      headers: Object.fromEntries(
        Object.entries(wire.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
      ),
      body: new Uint8Array(body),
    };
    const parts = this.#parts(env, scope);
    const context: InboundContext = {
      vendor,
      baseUrl: `${parts.origin}/gatekeeper/${vendor}`,
      vars: env as unknown as Record<string, string | undefined>,
      stage: (connectionId, flow, complete) =>
        this.#locked(env, scope, connectionId, (host) => host.stage(flow, complete)),
      flowOpen: (connectionId, flow) =>
        this.#locked(env, scope, connectionId, (host) => host.flowOpen(flow)).catch(() => false),
      resourceByUrl: (url) => this.#resourceByUrl(env, scope, vendor, url),
    };
    return inClientScope(env, async () => {
      try {
        return await inbound(context, request);
      } catch (error) {
        // A provider's request is answered without the reason (it may quote its own data).
        console.error(`connections: ${vendor} inbound failed`, errorText(error).slice(0, 300));
        return { status: 500, headers: {}, body: "Internal error" };
      }
    });
  }

  /** The resource bound at `url` on a connection of `vendor`, with its context. */
  async #resourceByUrl(
    env: Env,
    scope: string,
    vendor: string,
    url: string,
  ): Promise<ResourceContext | null> {
    const row = await env.DB.query
      .selectFrom("core_connection_state")
      .select(["connection_id", "key"])
      .where("part", "=", "resource")
      .where(sql<boolean>`value ->> 'url' = ${url}`)
      .executeTakeFirst();
    if (!row) return null;
    const host = new ConnectionHost(this.#parts(env, scope), row.connection_id);
    const context = await host.resourceContext(row.key);
    return context.resource && context.vendor === vendor ? context : null;
  }
}
