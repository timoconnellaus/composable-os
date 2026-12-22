// The caller's address (stage 68 step 7): the one function every per-address limit and record
// reads, in place of six reads of Cloudflare's `cf-connecting-ip`.
//
// The host's entry decides it and stamps it on the request under `CALLER_ADDRESS_HEADER`, after
// removing whatever the caller sent under that name: on the Node host the entry's own
// `stampCallerAddress` (the socket's address locally; on the box, the address CloudFront forwards,
// whose header is a setting stage 70 fills). Nothing below the entry reads a forwarded header of
// its own. The name stays `cf-connecting-ip`: Better Auth's per-address limit reads it
// (packages/auth), and a client app's Worker forwards its browser's under it over the binding
// (packages/client, ADR 0940).

/** The header the entry stamps the caller's address under. */
export const CALLER_ADDRESS_HEADER = "cf-connecting-ip";

/** The caller's address as the entry decided it, or null when it named none. */
export function callerAddress(request: Request | { headers: Headers }): string | null {
  const value = request.headers.get(CALLER_ADDRESS_HEADER)?.trim();
  return value ? value : null;
}

/**
 * `request`'s headers with the caller's address the entry decided, and nothing the caller sent
 * under that name: the address, or no header at all when there is none.
 */
export function stampCallerAddress(headers: Headers, address: string | null | undefined): Headers {
  headers.delete(CALLER_ADDRESS_HEADER);
  const value = address?.trim();
  if (value) headers.set(CALLER_ADDRESS_HEADER, value);
  return headers;
}
