import { host } from "@composable-os/hosts/active";
import { productName } from "@composable-os/product";
// The fake provider's HTML responses. The handoff page follows the vendored kit's
// connectHandoffPageHtml (the final page of every connect flow; the kit went in stage 73 step 9):
// it sends the popup to `<targetOrigin>/connect/handoff#<ticket>`, where the CRM redeems the
// ticket over the initiating user's session with the popup's nonce. The fragment never reaches a server.

export function htmlResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Text or a quoted attribute value, escaped for HTML (as the vendored kit's escapeHtml was). */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function connectHandoffPageHtml(handoff: { targetOrigin: string; ticket: string }): string {
  let origin = "";
  try {
    origin = new URL(handoff.targetOrigin).origin;
  } catch {}
  if (origin === "" || origin === "null" || origin !== handoff.targetOrigin)
    throw new Error("The handoff's targetOrigin is not an origin");
  const literal = (s: string) => JSON.stringify(s).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Connected</title></head>
<body><main><h1>Connected</h1><p>Returning to ${productName(host)}…</p></main>
<script>
(function () {
  var ticket = ${literal(handoff.ticket)};
  var target = ${literal(origin)};
  window.location.replace(target + "/connect/handoff#" + encodeURIComponent(ticket));
})();
</script></body></html>`;
}
