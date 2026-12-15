// Node's HTTP server in front of the app's `fetch` (stage 68 step 7): each request turned into a
// web `Request` and the `Response` written back, as TanStack Start's own Node server would. The
// caller's address is decided here, once, and stamped on the request (`stampCallerAddress`):
// whatever the caller sent under that header is dropped, then the trusted proxy's header (the
// `callerAddressHeader` setting, stage 70's CloudFront) or, with none, the socket's address.

import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { stampCallerAddress } from "@composable-os/core/caller-address";

export interface RequestOptions {
  /** The header a trusted proxy names the caller in; null: the socket's address. */
  callerAddressHeader: string | null;
  /** The scheme the host is reached by when the proxy does not say (`x-forwarded-proto`). */
  protocol?: "http" | "https";
  /**
   * The response `req` is answered on: the request's signal is aborted when the client closes the
   * connection before the response is written, as srvx (Vite's dev server) does.
   */
  res?: ServerResponse;
}

/** A signal aborted when the client goes away before `res` is written to the end. */
function clientSignal(req: IncomingMessage, res: ServerResponse): AbortSignal {
  const controller = new AbortController();
  res.once("close", () => {
    if (req.errored) controller.abort(req.errored);
    else if (!res.writableEnded) controller.abort();
  });
  return controller.signal;
}

/**
 * Whether `error` is only the client having gone away while `request` was answered: its signal
 * aborted (the browser navigated or cancelled a fetch) and the error is that abort, or the reset
 * of the request's body under it. Nobody is left to answer, and it is no fault of the host's, so
 * the entries do not log it (stage 68 step 12).
 */
export function closedByClient(request: Request, error: unknown): boolean {
  if (!request.signal.aborted) return false;
  if (error === request.signal.reason) return true;
  const { name, code, message } = (error ?? {}) as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };
  return (
    name === "AbortError" || code === "ECONNRESET" || code === "ABORT_ERR" || message === "aborted"
  );
}

/** Why a request was cut short when its client went away: an abort, with nginx's 499 for its status. */
class ClientClosed extends Error {
  override readonly name = "AbortError";
  readonly status = 499;
}

/**
 * `request` for TanStack Start, whose signal aborts when the client goes away with a reason that
 * carries a status (499). Start throws the signal's reason when it is aborted, and logs an error
 * that has no status of its own: srvx's bare abort, under `pnpm dev`, filled the log for every
 * page a browser left (stage 68 step 12). A request whose client is there is unchanged.
 */
export function quietWhenClientCloses(request: Request): Request {
  const controller = new AbortController();
  const closed = () =>
    controller.abort(
      new ClientClosed("The client closed the request", { cause: request.signal.reason }),
    );
  if (request.signal.aborted) closed();
  else request.signal.addEventListener("abort", closed, { once: true });
  // Built from its parts, not `new Request(request)`: under `pnpm dev` the request is srvx's own
  // class, which a web Request cannot be copied from.
  const body = request.method === "GET" || request.method === "HEAD" ? null : request.body;
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body,
    signal: controller.signal,
    redirect: request.redirect,
    // Node's Request needs it for a streamed body.
    ...(body ? { duplex: "half" } : {}),
  } as RequestInit);
}

/** The answer to a request whose client has gone: nobody reads it (nginx's 499). */
export function clientClosedResponse(): Response {
  return new Response(null, { status: 499 });
}

/** The first address a forwarding header names (`a, b, c` is the client, then each proxy). */
function firstAddress(value: string | string[] | undefined): string | null {
  const text = Array.isArray(value) ? value[0] : value;
  const first = text?.split(",")[0]?.trim();
  return first ? first : null;
}

/**
 * CloudFront's viewer header (the box's, stage 70): `address:port`, an IPv6 address unbracketed
 * (`2001:db8::1:46532`). CloudFront sets it and replaces any the caller sent.
 */
export const CLOUDFRONT_VIEWER_ADDRESS = "cloudfront-viewer-address";

/** The address in CloudFront's `address:port`, the port dropped. */
export function viewerAddress(value: string | string[] | undefined): string | null {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  if (!text) return null;
  const bracketed = /^\[([^\]]+)\]:\d+$/.exec(text);
  if (bracketed) return bracketed[1] as string;
  const at = text.lastIndexOf(":");
  return at > 0 && /^\d+$/.test(text.slice(at + 1)) ? text.slice(0, at) : text;
}

/** The caller's address for `req`: the trusted proxy's word, else the socket's. */
export function callerAddressOf(req: IncomingMessage, header: string | null): string | null {
  if (header === CLOUDFRONT_VIEWER_ADDRESS) return viewerAddress(req.headers[header]);
  if (header) return firstAddress(req.headers[header]);
  const socket = req.socket.remoteAddress ?? null;
  // An IPv4 caller on a dual-stack socket reads as ::ffff:a.b.c.d.
  return socket?.startsWith("::ffff:") ? socket.slice(7) : socket;
}

/** `req` as a web `Request`, its body a stream, the caller's address stamped by the host. */
export function toRequest(req: IncomingMessage, options: RequestOptions): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const one of value) headers.append(name, one);
    else headers.set(name, value);
  }
  stampCallerAddress(headers, callerAddressOf(req, options.callerAddressHeader));
  // Behind the trusted proxy only: CloudFront reaches the box over plain HTTP and says the
  // viewer's scheme in its own header; without it the request's origin would be http:// and every
  // write from the site's own https:// pages would fail the same-origin rule.
  const forwarded = options.callerAddressHeader
    ? firstAddress(req.headers["cloudfront-forwarded-proto"] ?? req.headers["x-forwarded-proto"])
    : null;
  const protocol = forwarded === "https" || forwarded === "http" ? forwarded : options.protocol;
  const url = new URL(req.url ?? "/", `${protocol ?? "http"}://${req.headers.host ?? "localhost"}`);
  const method = req.method ?? "GET";
  const body =
    method === "GET" || method === "HEAD"
      ? undefined
      : (Readable.toWeb(req) as unknown as ReadableStream<Uint8Array>);
  return new Request(url, {
    method,
    headers,
    body,
    ...(options.res ? { signal: clientSignal(req, options.res) } : {}),
    // Node's Request needs it for a streamed body.
    duplex: "half",
  } as RequestInit);
}

/** Writes `response` to `res`: its status, its headers (each cookie its own), then its body. */
export async function writeResponse(
  res: ServerResponse,
  response: Response,
  method = "GET",
): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") headers[name] = value;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) headers["set-cookie"] = cookies;
  res.writeHead(response.status, response.statusText || undefined, headers);
  if (!response.body || method === "HEAD") {
    res.end();
    return;
  }
  const body = Readable.fromWeb(response.body as unknown as NodeReadableStream<Uint8Array>);
  await new Promise<void>((resolve, reject) => {
    body.on("error", reject);
    res.on("close", resolve);
    res.on("error", reject);
    body.pipe(res);
  }).catch((error: unknown) => {
    res.destroy(error as Error);
  });
}
