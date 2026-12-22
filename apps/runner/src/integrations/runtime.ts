// The IntegrationRuntime port (packages/core integrations/runtime.ts) as cos-runner implements it:
// every call is a local call to the connections process (stage 73, `CONNECTIONS`), which alone
// holds provider credentials. cos-app reaches the same methods over RPC (the Runner entrypoint).
// The integration host Durable Object that served it on Workers was deleted in stage 73 step 9.
import { type IntegrationRuntime, OperationError } from "@composable-os/core";
import { WouldHaveSentError } from "@composable-os/db/client-draft";
import { connectionsOf, connectionsRuntime } from "../connections/client.ts";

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
  const connections = connectionsOf(env);
  if (connections) return typedRuntime(connectionsRuntime(env, connections));
  return typedRuntime(noConnections());
}

/**
 * A host with no connections process (the products' and two-client suites on the Workers pool):
 * no gatekeeper is offered and every connection's method is refused.
 */
function noConnections(): IntegrationRuntime {
  const refuse = async () => {
    throw new OperationError("integration_error", "This host has no connections process");
  };
  return {
    availableVendors: async () => [],
    hostMail: async () => null,
    startConnect: refuse,
    provision: refuse,
    redeem: refuse,
    reconnect: refuse,
    disconnect: refuse,
    bindResource: refuse,
    unbindResource: refuse,
    supportedResources: refuse,
    configure: refuse,
    call: refuse,
    callAsHost: refuse,
    sendRoutineMessage: refuse,
    sendRoutineText: refuse,
    types: refuse,
    applyOutbound: refuse,
    rejectOutbound: refuse,
    setSync: refuse,
    syncNow: refuse,
  };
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
