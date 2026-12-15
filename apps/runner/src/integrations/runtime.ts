// The IntegrationRuntime port (packages/core integrations/runtime.ts) as cos-runner implements it:
// every call goes to the connection's own integration host Durable Object (ADR 0110). cos-app
// reaches the same methods over RPC (the Runner entrypoint).
import {
  CATALOGUE,
  type IntegrationRuntime,
  OperationError,
  vendorBinding,
} from "@composable-os/core";
import { WouldHaveSentError } from "@composable-os/db/client-draft";
import { gatekeeperOffered } from "@composable-os/db/client-entries";
import { connectionsOf, connectionsRuntime } from "../connections/client.ts";
import { hostMail } from "./host-mail.ts";

export function hostFor(env: Env, connectionId: string) {
  return env.INTEGRATION_HOST.getByName(connectionId);
}

/** Vendors with a GATEKEEPER_<NAME> binding here (the fake one only when turned on). */
export function availableVendors(env: Env): string[] {
  const bindings = env as unknown as Record<string, unknown>;
  return CATALOGUE.filter((entry) => {
    if (entry.vendor === "fake" && env.INTEGRATIONS_FAKE_PROVIDER !== "true") return false;
    // On a many-client host, never a gatekeeper that holds one account for every client
    // (`ENV_NAMES`, stage 66, ADR 0615): it is not in a client's environment at all.
    return (
      Boolean(bindings[vendorBinding(entry.vendor)]) &&
      gatekeeperOffered(env, vendorBinding(entry.vendor)).offered
    );
  }).map((entry) => entry.vendor);
}

/** A gatekeeper or host failure, as a typed error the caller sees (not "Internal error"). */
function typed<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof OperationError) throw error;
      const message = error instanceof Error ? error.message : String(error);
      // Refused in a draft scope (stage 87 step 2): said as what it is, never as a failure.
      if (error instanceof WouldHaveSentError) {
        throw new OperationError("would_have_sent", message.slice(0, 2000));
      }
      throw new OperationError("integration_error", message.slice(0, 2000));
    }
  };
}

export function integrationRuntime(env: Env): IntegrationRuntime {
  // The Node host (stage 73): the connections process, over the local call. The integration host
  // Durable Object below is the Workers suite's until stage 73 step 9 deletes it.
  const connections = connectionsOf(env);
  if (connections) return typedRuntime(connectionsRuntime(env, connections));
  const runtime: IntegrationRuntime = {
    availableVendors: async () => availableVendors(env),
    startConnect: (i) =>
      hostFor(env, i.connectionId).startConnect({
        vendor: i.vendor,
        userId: i.userId,
        ...(i.appOrigin ? { appOrigin: i.appOrigin } : {}),
      }),
    provision: (i) =>
      hostFor(env, i.connectionId).provision({ vendor: i.vendor, userId: i.userId }),
    redeem: (i) =>
      hostFor(env, i.connectionId).redeem({ ticket: i.ticket, nonce: i.nonce, userId: i.userId }),
    reconnect: (i) =>
      hostFor(env, i.connectionId).reconnect({
        userId: i.userId,
        ...(i.appOrigin ? { appOrigin: i.appOrigin } : {}),
      }),
    disconnect: (i) => hostFor(env, i.connectionId).disconnect(),
    bindResource: (i) => hostFor(env, i.connectionId).bindResource(i.url),
    unbindResource: (i) => hostFor(env, i.connectionId).unbindResource(i.key),
    supportedResources: (i) => hostFor(env, i.connectionId).supportedResources(),
    configure: (i) => hostFor(env, i.connectionId).configure(i.pattern, i.method, i.args),
    call: (i) =>
      hostFor(env, i.connectionId).call({
        resource: i.resource,
        method: i.method,
        args: i.args,
        caller: i.caller,
      }),
    callAsHost: (i) =>
      hostFor(env, i.connectionId).callAsHost({
        resource: i.resource,
        method: i.method,
        args: i.args,
        purpose: i.purpose,
        ...(i.origin ? { origin: i.origin } : {}),
      }),
    // The host's built-in mail on a host of many clients (ADR 0991), from the client's own env.
    hostMail: () => hostMail(env),
    // A host kind's routine message (ADR 0670): the row's own words, as a pack's routine email.
    sendRoutineMessage: (i) =>
      hostFor(env, i.connectionId).sendRoutineMail({ id: i.id, resource: i.resource }),
    // A routine text (ADR 0672): claimed and sent by the text connection's host, the row's own words.
    sendRoutineText: (i) =>
      hostFor(env, i.connectionId).sendRoutineText({ id: i.id, resource: i.resource }),
    types: (i) => hostFor(env, i.connectionId).types(i.resource),
    applyOutbound: (i) =>
      hostFor(env, i.connectionId).applyOutbound(i.facetKey, i.action, i.stoppable),
    rejectOutbound: (i) => hostFor(env, i.connectionId).rejectOutbound(i.facetKey, i.action),
    setSync: (i) => hostFor(env, i.connectionId).setSync(i.config),
    syncNow: (i) => hostFor(env, i.connectionId).syncNow(),
  };
  return typedRuntime(runtime);
}

/** Every method's failure as a typed error the caller sees. */
function typedRuntime(runtime: IntegrationRuntime): IntegrationRuntime {
  return Object.fromEntries(
    Object.entries(runtime).map(([name, fn]) => [
      name,
      typed(fn as (i: unknown) => Promise<unknown>),
    ]),
  ) as unknown as IntegrationRuntime;
}

/** R2 for email bodies (ADR 0112). */
export function blobStore(env: Env) {
  const bucket = env.BLOBS;
  if (!bucket) return undefined;
  return {
    get: async (key: string) => (await bucket.get(key))?.text() ?? null,
    put: async (key: string, value: string) => {
      await bucket.put(key, value);
    },
    delete: async (keys: string[]) => {
      if (keys.length) await bucket.delete(keys);
    },
  };
}
