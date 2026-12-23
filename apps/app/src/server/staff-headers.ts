// The headers every answer of the staff address carries (ADR 1520), as a client's own web address
// has had them since the front was written (`withFrontHeaders`, @composable-os/db/front):
//
// - `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on
//   everything;
// - on a page (`text/html`), `X-Frame-Options: SAMEORIGIN` and, when the page sets no content
//   security policy of its own, `frame-ancestors 'self'`: the app is framed by its own pages and
//   by nobody else's;
// - over HTTPS, `Strict-Transport-Security` for a day, on this hostname only.
//
// A header an answer already sets is kept: the desk's pages, the consent page, the native sign-in
// page, a served file and a feed each say something stricter, and that stands. The builder's
// preview is not answered through here (its pages are framed by the Build page, build/preview.ts),
// nor is a client's web address (the front's own headers) or the callback address.

/**
 * A day, in seconds: a browser remembers it for as long as it says, so it starts short (ADR 1520;
 * the owner may raise it to a year). No `includeSubDomains`: a hostname speaks for itself only.
 */
const HSTS = "max-age=86400";
const HSTS_NAME = "strict-transport-security";

const EVERY: ReadonlyArray<readonly [string, string]> = [
  ["x-content-type-options", "nosniff"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
];

/** The headers `response` to `request` lacks, by name. */
function missing(request: Request, response: Response): Array<readonly [string, string]> {
  const out = EVERY.filter(([name]) => !response.headers.has(name));
  const type = response.headers.get("content-type") ?? "";
  if (/^text\/html\b/i.test(type)) {
    if (!response.headers.has("x-frame-options")) out.push(["x-frame-options", "SAMEORIGIN"]);
    if (!response.headers.has("content-security-policy")) {
      out.push(["content-security-policy", "frame-ancestors 'self'"]);
    }
  }
  if (new URL(request.url).protocol === "https:" && !response.headers.has(HSTS_NAME)) {
    out.push([HSTS_NAME, HSTS]);
  }
  return out;
}

/**
 * `response` with the staff address's headers it lacks. A socket's answer (101) is left as it is:
 * it has no page and cannot be made again.
 */
export function withStaffHeaders(request: Request, response: Response): Response {
  if (response.status === 101) return response;
  const add = missing(request, response);
  if (!add.length) return response;
  try {
    for (const [name, value] of add) response.headers.set(name, value);
    return response;
  } catch {
    // Its headers cannot be changed (an answer passed on from a fetch): the same answer, made again.
    const headers = new Headers(response.headers);
    for (const [name, value] of add) headers.set(name, value);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}
