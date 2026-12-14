// The app's server entry: TanStack Start's (vite.config.ts builds it), and the Node host's (stage
// 68 step 7). The entry that reads the process environment (node/main.mjs; node/dev.mjs under
// `pnpm dev`) calls `startHost` with its settings, once; every request then goes through the
// host's entries (src/server/entry.ts), each of which decides the client first (stage 66, ADR
// 0615). The desk origin (its own hostname, src/server/http/desk.ts) is answered first and serves
// nothing else; then /support/enter and /support/exit (hosted support access,
// src/server/support.ts); the HTTP surface for client apps (/api/v1/*, src/server/http/api.ts)
// next; OAuth 2.1 and /mcp (src/server/mcp/handler.ts) wrap TanStack Start, which handles every
// other request.

import handler from "@tanstack/react-start/server-entry";
import { type NodeHost, startNodeHost } from "./node/host.ts";
import type { HostSettings } from "./node/settings.ts";
import type { AppParts } from "./server/entry.ts";
import { createAppHandler } from "./server/mcp/handler.ts";

export { serveHost, shutDownOnSignal } from "./node/serve.ts";
export { readSettings, servesHttp } from "./node/settings.ts";

const parts: AppParts = {
  app: createAppHandler({ fetch: (request) => handler.fetch(request) }),
  start: (request) => handler.fetch(request),
};

let host: NodeHost | null = null;

/** Starts the host in this process with `settings` (the entry's, from the process environment). */
export function startHost(settings: HostSettings): NodeHost {
  if (host) throw new Error("The host is started once per process");
  host = startNodeHost(settings, parts);
  return host;
}

export default {
  /**
   * One request. The Node entry calls the host's own `fetch`; under `pnpm dev`, Vite's dev server
   * calls this one, after the dev entry has started the host.
   */
  fetch(request: Request): Promise<Response> {
    if (!host) throw new Error("The host has not started: startHost first");
    return host.fetch(request);
  },
};
