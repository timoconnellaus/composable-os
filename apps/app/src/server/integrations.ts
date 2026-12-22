// cos-app's side of the integration host (ADR 0050, ADR 0110). The IntegrationRuntime port is
// cos-runner's (one integration host Durable Object per connection), reached over the RUNNER
// service binding. cos-app adds what only it knows: the request's public origin, where connect
// popups are handed back (/connect/handoff), and the public `/gatekeeper/<vendor>/*` routes
// (OAuth redirects, connect pages, provider pushes), which it proxies to the runner.

import type { BlobStore, IntegrationRuntime } from "@composable-os/core";
import type { Bucket } from "@composable-os/db/bucket";
import type { RunnerRpc } from "@composable-os/runner/rpc";
import { type RunnerBinding, runner } from "./runner.ts";

const METHODS = [
  "availableVendors",
  "startConnect",
  "provision",
  "redeem",
  "reconnect",
  "disconnect",
  "bindResource",
  "unbindResource",
  "supportedResources",
  "configure",
  "call",
  // Stage 25 (ADR 0429): the host's own calls, for order checkouts and confirmation emails.
  "callAsHost",
  // ADR 0991: the host's built-in mail on a host of many clients.
  "hostMail",
  "types",
  "applyOutbound",
  "rejectOutbound",
  "setSync",
  "syncNow",
] as const satisfies readonly (keyof IntegrationRuntime)[];

/** The runtime over RPC; `appOrigin` (the request's origin) is added to connect flows. */
export function integrationRuntimeFor(
  env: { RUNNER?: RunnerBinding },
  appOrigin?: string,
): IntegrationRuntime | undefined {
  if (!env.RUNNER) return undefined;
  const rpc = runner({ RUNNER: env.RUNNER }) as unknown as RunnerRpc;
  const runtime = Object.fromEntries(
    METHODS.map((method) => [
      method,
      (input: Record<string, unknown> | undefined) => {
        const withOrigin =
          appOrigin && (method === "startConnect" || method === "reconnect")
            ? { ...input, appOrigin }
            : input;
        return rpc.integration(method, withOrigin as never);
      },
    ]),
  );
  // The app's own address (ADR 1630) is answered here, not by the runner.
  return {
    ...runtime,
    ...(appOrigin ? { appOrigin: async () => appOrigin } : {}),
  } as unknown as IntegrationRuntime;
}

/** The bucket for synced email bodies (ADR 0112). */
export function blobStoreFor(env: { BLOBS?: Bucket }): BlobStore | undefined {
  const bucket = env.BLOBS;
  if (!bucket) return undefined;
  return {
    get: async (key) => (await bucket.get(key))?.text() ?? null,
    put: async (key, value) => {
      await bucket.put(key, value);
    },
    delete: async (keys) => {
      if (keys.length) await bucket.delete(keys);
    },
    list: async (prefix, cursor) => {
      const page = await bucket.list({ prefix, ...(cursor ? { cursor } : {}) });
      return {
        keys: page.objects.map((o) => o.key),
        ...(page.truncated ? { cursor: page.cursor } : {}),
      };
    },
  };
}

const VENDOR_RE = /^\/gatekeeper\/([a-z][a-z0-9-]{1,40})(\/|$)/;

/**
 * `/gatekeeper/<vendor>/*` → the gatekeeper Worker, through cos-runner. Public (no session):
 * OAuth providers redirect here and push notifications arrive here; each gatekeeper
 * authenticates its own routes (nonces, signatures).
 */
export async function proxyGatekeeper(
  env: { RUNNER?: RunnerBinding },
  request: Request,
): Promise<Response> {
  const vendor = VENDOR_RE.exec(new URL(request.url).pathname)?.[1];
  if (!vendor || !env.RUNNER) return new Response("Not found", { status: 404 });
  const rpc = runner({ RUNNER: env.RUNNER }) as unknown as RunnerRpc;
  return rpc.gatekeeperFetch(vendor, request);
}
