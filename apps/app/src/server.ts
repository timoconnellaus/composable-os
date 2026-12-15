// The app's server entry: TanStack Start's (vite.config.ts builds it), and the Node host's (stage
// 68 step 7). The entry that reads the process environment (node/main.mjs; node/dev.mjs under
// `pnpm dev`) calls `startHost` with its settings, once; every request then goes through the
// host's entries (src/server/entry.ts), each of which decides the client first (stage 66, ADR
// 0615). The desk origin (its own hostname, src/server/http/desk.ts) is answered first and serves
// nothing else; then /support/enter and /support/exit (hosted support access,
// src/server/support.ts); the HTTP surface for client apps (/api/v1/*, src/server/http/api.ts)
// next; OAuth 2.1 and /mcp (src/server/mcp/handler.ts) wrap TanStack Start, which handles every
// other request.

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import handler from "@tanstack/react-start/server-entry";
import { type NodeHost, startNodeHost } from "./node/host.ts";
import { quietWhenClientCloses } from "./node/http.ts";
import type { HostSettings } from "./node/settings.ts";
import type { AppParts } from "./server/entry.ts";
import { createAppHandler } from "./server/mcp/handler.ts";

export {
  OperatorUsage,
  RESULT_PREFIX as OPERATOR_RESULT_PREFIX,
  runOperator,
  serveOperator,
} from "./node/operator.ts";
export { serveHost, shutDownOnSignal } from "./node/serve.ts";
export { bucketSettings, readSettings, servesHttp } from "./node/settings.ts";

/** TanStack Start, which logs nothing for a request whose client went away (node/http.ts). */
const start = (request: Request) => handler.fetch(quietWhenClientCloses(request));

const parts: AppParts = {
  app: createAppHandler({ fetch: start }),
  start,
};

let host: NodeHost | null = null;

/**
 * Under `pnpm dev`, the started host's settings and the host itself, kept on the process: an edit
 * makes Vite evaluate this module again, and the new copy starts a host of its own code with the
 * same settings, the old one closed first. Development only.
 */
const DEV_HOST = Symbol.for("composable-os.dev-host");
type DevHost = { settings: HostSettings; host: NodeHost };
const devHosts = globalThis as unknown as Record<symbol, DevHost | undefined>;

/** Starts the host in this process with `settings` (the entry's, from the process environment). */
export function startHost(settings: HostSettings): NodeHost {
  if (host) throw new Error("The host is started once per process");
  host = startNodeHost(settings, parts);
  if (settings.development) devHosts[DEV_HOST] = { settings, host };
  return host;
}

/** This copy's host under `pnpm dev`, after an edit: the previous copy's closed, this one's started. */
let restarting: Promise<NodeHost | null> | null = null;
function devHostAfterEdit(): Promise<NodeHost | null> {
  restarting ??= (async () => {
    const previous = devHosts[DEV_HOST];
    if (!previous) return null;
    await previous.host.close(1_000);
    host = startNodeHost(previous.settings, parts);
    devHosts[DEV_HOST] = { settings: previous.settings, host };
    return host;
  })();
  return restarting;
}

/**
 * Under `pnpm dev`, an upgrade request Vite's server does not take (a live socket, stage 74): to
 * the host serving now. The Node entry's own server hands them to its host (node/serve.ts).
 */
export function devUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
  const serving = devHosts[DEV_HOST]?.host ?? host;
  if (serving) serving.upgrade(req, socket, head);
  else socket.destroy();
}

/** The host serving now under `pnpm dev` (the last copy's), for the dev entry to close on exit. */
export function currentDevHost(): NodeHost | null {
  return devHosts[DEV_HOST]?.host ?? host;
}

export default {
  /**
   * One request. The Node entry calls the host's own `fetch`; under `pnpm dev`, Vite's dev server
   * calls this one, after the dev entry has started the host.
   */
  async fetch(request: Request): Promise<Response> {
    const started = host ?? (await devHostAfterEdit());
    if (!started) throw new Error("The host has not started: startHost first");
    return started.fetch(request);
  },
};
