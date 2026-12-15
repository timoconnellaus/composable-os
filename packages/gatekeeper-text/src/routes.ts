// The public route, which the host passes through unchanged to the connections process (stage 73
// step 5) from /gatekeeper/text/* (the provider calls it, so no sign-in stands in front):
//
//   POST {base}/in/<provider>   the provider's webhook: delivery receipts and replies
//
// Only the provider this deployment uses has a route; its signature is checked before anything is
// read. A good delivery is answered 200 once stored (a replay is answered and not stored again); a
// bad one 401 with a fixed reason that quotes nothing from the request.

import { baseUrl, type ProviderEvent, providerModule, type TextEnv } from "./provider.js";

const MAX_BODY_BYTES = 64 * 1024;

/** A request as the connections process hands it: lower-case header names, the body's bytes. */
export interface TextRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Uint8Array;
}

export interface TextAnswer {
  status: number;
  headers: Record<string, string>;
  body: string;
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): TextAnswer {
  return {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
    body: JSON.stringify(body),
  };
}

const notFound = () => json(404, { ok: false, error: "not found" });

function relativePath(env: TextEnv, pathname: string): string | undefined {
  const basePath = new URL(baseUrl(env)).pathname.replace(/\/+$/, "");
  if (basePath === "") return pathname;
  if (!pathname.startsWith(`${basePath}/`)) return undefined;
  return pathname.slice(basePath.length);
}

/** Records one verified delivery: whether it was seen before. */
export type Receive = (
  provider: string,
  eventId: string,
  events: ProviderEvent[],
) => Promise<{ duplicate: boolean }>;

/** Serves the webhook route. */
export async function handleRequest(
  request: TextRequest,
  env: TextEnv,
  receive: Receive,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<TextAnswer> {
  const path = relativePath(env, new URL(request.url).pathname);
  if (path === undefined || !path.startsWith("/in/")) return notFound();
  const found = providerModule(env);
  if ("problem" in found || path !== `/in/${found.name}`) return notFound();
  if (request.method !== "POST") {
    return json(405, { ok: false, error: "method not allowed" }, { allow: "POST" });
  }
  if (request.body.byteLength > MAX_BODY_BYTES) return json(413, { ok: false, error: "too large" });
  const verified = await found.module
    .open(env)
    .verifyWebhook(request.headers, request.body, nowSeconds);
  if (!verified.ok) return json(401, { ok: false, error: verified.reason });
  const { duplicate } = await receive(found.name, verified.eventId, verified.events);
  return json(200, { ok: true, duplicate });
}
