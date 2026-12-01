// Live updates in cos-app (stage 83 step 1, ADR 1030): the client's live room, what tells it a
// commit's topics, its two socket addresses and the signer of a live read's ticket.
//
//   GET /api/v1/live   staff and native callers, from any origin the HTTP surface allows
//   GET /live          on the desk origin: a screen (an enrolled device)
//
// Neither reads a credential: the socket's first message is a ticket, which the room checks.
import { waitUntil } from "cloudflare:workers";
import {
  apiOriginCheck,
  type CommitEvent,
  isLiveTopic,
  type LiveTicketSigner,
  liveTicketSigner,
  parseAllowedOrigins,
} from "@composable-os/core";
import type { LiveRoom } from "./room.ts";

/** The app's socket, beside the HTTP surface. */
export const LIVE_SOCKET_PATH = "/api/v1/live";
/** The screen's socket, on the desk origin. */
export const DESK_LIVE_PATH = "/live";
/** The room's name inside the client's namer: one room per client. */
const ROOM = "live";

export interface LiveEnv {
  LIVE_ROOM?: DurableObjectNamespace<LiveRoom>;
  BETTER_AUTH_SECRET?: string;
  COS_CLIENT_ID?: string;
  API_ALLOWED_ORIGINS?: string;
}

/** Tells the client's room what a commit changed. Never throws: a write never fails for it. */
export async function announceLive(env: LiveEnv, topics: readonly string[]): Promise<void> {
  const room = env.LIVE_ROOM;
  const own = topics.filter(isLiveTopic);
  if (!room || !own.length) return;
  try {
    await room.getByName(ROOM).announce(own);
  } catch (error) {
    console.error("live topics could not be announced", error);
  }
}

/** `{ onCommitted }` that announces a commit's topics after the answer, or nothing here. */
export function liveCommitHook(env: LiveEnv): ((event: CommitEvent) => void) | undefined {
  if (!env.LIVE_ROOM) return undefined;
  return (event) => {
    if (!event.topics.length) return;
    const sent = announceLive(env, event.topics);
    try {
      waitUntil(sent);
    } catch {
      // Outside a request (tests): the promise still runs.
    }
  };
}

/** Two post-commit hooks as one (the embedding drain and the live room). */
export function bothCommitHooks(
  a: ((event: CommitEvent) => void) | undefined,
  b: ((event: CommitEvent) => void) | undefined,
): ((event: CommitEvent) => void) | undefined {
  if (!a || !b) return a ?? b;
  return (event) => {
    try {
      a(event);
    } finally {
      b(event);
    }
  };
}

/** The signer of this client's live tickets, or none without the staff auth secret. */
export function liveSignerFor(env: LiveEnv): LiveTicketSigner | undefined {
  if (!env.BETTER_AUTH_SECRET || !env.LIVE_ROOM) return undefined;
  return liveTicketSigner({ secret: env.BETTER_AUTH_SECRET, client: env.COS_CLIENT_ID ?? "" });
}

/**
 * A socket request, handed to the client's room. `origin` decides who may open one from a
 * browser: the HTTP surface's rule at `/api/v1/live`, the desk's own page at the desk's `/live`.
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
  if (!env.LIVE_ROOM) return new Response("Live updates are not set up here", { status: 503 });
  return env.LIVE_ROOM.getByName(ROOM).fetch(request);
}
