// Live updates in the web process (stage 83 step 1, ADR 1030; on Node, stage 74): the two socket
// addresses, which hand the socket to the process's live sockets (sockets.ts), and the signer of a
// live read's ticket.
//
//   GET /api/v1/live   staff and native callers, from any origin the HTTP surface allows
//   GET /live          on the desk origin: a screen (an enrolled device)
//
// Neither reads a credential: the socket's first message is a ticket, which the sockets check. A
// write tells them what it changed with a notice in its own transaction (core's live/notice.ts),
// heard on the process's one listening connection (src/node/host.ts).
import {
  apiOriginCheck,
  type LiveTicketSigner,
  liveTicketSigner,
  parseAllowedOrigins,
} from "@composable-os/core";
import type { CrmDb } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import type { LiveSockets } from "./sockets.ts";
import { takeSocket } from "./upgrade.ts";

/** The app's socket, beside the HTTP surface. */
export const LIVE_SOCKET_PATH = "/api/v1/live";
/** The screen's socket, on the desk origin. */
export const DESK_LIVE_PATH = "/live";

export interface LiveEnv {
  /** The web process's live sockets (src/node/host.ts); absent in a process that holds none. */
  LIVE_SOCKETS?: LiveSockets;
  DB: CrmDb;
  BETTER_AUTH_SECRET?: string;
  COS_CLIENT_ID?: string;
  API_ALLOWED_ORIGINS?: string;
}

/** The signer of this client's live tickets, or none without the staff auth secret or sockets. */
export function liveSignerFor(env: LiveEnv): LiveTicketSigner | undefined {
  if (!env.BETTER_AUTH_SECRET || !env.LIVE_SOCKETS) return undefined;
  return liveTicketSigner({ secret: env.BETTER_AUTH_SECRET, client: env.COS_CLIENT_ID ?? "" });
}

/**
 * A socket request, taken for the client's live sockets. `surface` decides who may open one from
 * a browser: the HTTP surface's rule at `/api/v1/live`, the desk's own page at the desk's `/live`.
 */
export async function liveSocket(
  request: Request,
  env: LiveEnv,
  surface: "api" | "desk",
): Promise<Response> {
  if (request.method !== "GET") return new Response("Use GET", { status: 405 });
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected a WebSocket", { status: 426 });
  }
  const origin = request.headers.get("origin");
  const allowed =
    surface === "api"
      ? apiOriginCheck(request, parseAllowedOrigins(env.API_ALLOWED_ORIGINS)).ok
      : !origin || origin === new URL(request.url).origin;
  if (!allowed) return new Response("This origin may not open the live socket", { status: 403 });
  const sockets = env.LIVE_SOCKETS;
  const accept = sockets ? takeSocket(request) : undefined;
  if (!sockets || !accept) {
    return new Response("Live updates are not set up here", { status: 503 });
  }
  const client = { scope: jobScopeOf(env), env };
  accept((socket) => sockets.open(socket, client));
  // Not sent: the socket's handshake is the answer (src/node/upgrade.ts).
  return new Response(null, { status: 204 });
}
