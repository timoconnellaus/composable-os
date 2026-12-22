// Core's `IntegrationRuntime` port in web and worker (stage 73 step 2): every method is a local
// call to the connections process (`CONNECTIONS`, transport.ts), carrying the client's scope, which
// the client's own environment gives (jobScopeOf), never a caller. Core's port does not change.
import type { IntegrationRuntime } from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { clientSenderDomains } from "../integrations/senders.ts";
import type { InboundWire } from "./process.ts";
import { INBOUND_MAX_BYTES } from "./process.ts";
import type { ConnectionsBinding } from "./transport.ts";

/** The local call to the connections process, where this host has one. */
export function connectionsOf(env: object): ConnectionsBinding | null {
  const binding = (env as { CONNECTIONS?: unknown }).CONNECTIONS;
  return binding && typeof binding === "object" ? (binding as ConnectionsBinding) : null;
}

/** The connections process's own methods, beside core's port. */
export interface ConnectionsRuntime extends IntegrationRuntime {
  /** A connection's wake-up (deliver.ts): a staged connect's expiry, a sync pass. */
  wake(input: { connectionId: string }): Promise<void>;
  sendRoutineMessage: NonNullable<IntegrationRuntime["sendRoutineMessage"]>;
}

/** Core's port over the connections process, for the client of `env`. */
export function connectionsRuntime(env: Env, binding: ConnectionsBinding): ConnectionsRuntime {
  const scope = jobScopeOf(env);
  const call =
    <I, R>(method: string) =>
    (input: I) =>
      binding[method]?.(input, scope) as Promise<R>;
  return {
    availableVendors: () => binding.availableVendors?.(null, scope) as Promise<string[]>,
    startConnect: call("startConnect"),
    provision: call("provision"),
    redeem: call("redeem"),
    reconnect: call("reconnect"),
    disconnect: call("disconnect"),
    bindResource: call("bindResource"),
    unbindResource: call("unbindResource"),
    supportedResources: call("supportedResources"),
    configure: call("configure"),
    call: call("call"),
    callAsHost: call("callAsHost"),
    // The host's built-in mail on a host of many clients (ADR 0991): `con_host_mail` in the
    // connections process, from the client's own verified sender domains (stage 73 step 6).
    hostMail: async () =>
      clientSenderDomains(env) === null
        ? null
        : ((await binding.hostMail?.(null, scope)) as Awaited<
            ReturnType<NonNullable<IntegrationRuntime["hostMail"]>>
          >),
    sendRoutineMessage: call("sendRoutineMessage"),
    sendRoutineText: call("sendRoutineText"),
    types: call("types"),
    applyOutbound: call("applyOutbound"),
    rejectOutbound: call("rejectOutbound"),
    setSync: call("setSync"),
    syncNow: call("syncNow"),
    wake: call("wake"),
  };
}

/**
 * A request at `/gatekeeper/<vendor>/*`, passed to the connections process unchanged (its body's
 * bytes and its headers), so a provider's signature is checked where the secret is.
 */
export async function passInbound(
  env: Env,
  binding: ConnectionsBinding,
  vendor: string,
  request: Request,
): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > INBOUND_MAX_BYTES) return new Response("Too large", { status: 413 });
  const body =
    request.method === "GET" || request.method === "HEAD"
      ? new Uint8Array()
      : new Uint8Array(await request.arrayBuffer());
  if (body.byteLength > INBOUND_MAX_BYTES) return new Response("Too large", { status: 413 });
  const wire: InboundWire = {
    url: request.url,
    method: request.method,
    headers: Object.fromEntries(request.headers),
    body: Buffer.from(body).toString("base64"),
  };
  const answer = (await binding.inbound?.({ vendor, request: wire }, jobScopeOf(env))) as {
    status: number;
    headers: Record<string, string>;
    body: string;
  };
  return new Response(answer.status === 204 ? null : answer.body, {
    status: answer.status,
    headers: answer.headers,
  });
}
