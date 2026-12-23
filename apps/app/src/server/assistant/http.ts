// /api/assistant/* (ADR 0200, ADR 0340): the browser's and the evals' way into the person's one
// thread (thread.ts, rows in the client's schema since stage 72 step 3). The identity middleware
// has already resolved the Principal; these handlers resolve the CRM user and act on their thread
// only. Framework-free so it is tested directly; src/routes/api/assistant/* and the host's entry
// (the WebSocket, src/server/entry.ts) wrap it.
//
// Searching, deleting a message and marking the thread seen are operations (thread.*), called
// like any other from the UI.
import type { Principal } from "@composable-os/auth";
import {
  type ActingUser,
  AI_OFF_MESSAGE,
  type AssistantContext,
  aiOff,
  assistantContextSchema,
  resolveActingUser,
} from "@composable-os/core";
import { z } from "zod";
import { type LiveServerSocket, takeSocket } from "../live/upgrade.ts";
import { type AssistantEnv, type AssistantThread, assistantThread } from "./thread.ts";

export type AssistantHttpEnv = AssistantEnv;

const turnBody = z.object({
  text: z.string().trim().min(1).max(20_000),
  context: assistantContextSchema.optional(),
});

const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-store",
  "x-accel-buffering": "no",
};

function json(status: number, body: unknown, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers });
}

function problem(status: number, message: string): Response {
  return json(status, { error: { message } });
}

/** Writes are same-origin only (the server-function CSRF rule, for plain routes). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  return origin === new URL(request.url).origin;
}

interface Caller {
  user: ActingUser;
  thread: AssistantThread;
}

async function caller(
  env: AssistantHttpEnv,
  principal: Principal | null,
): Promise<Caller | Response> {
  if (!principal) return problem(401, "Sign in to continue");
  // Turned off (ADR 1790): every address of the assistant answers as one that does not exist,
  // whatever the page that called it showed.
  if (aiOff(env)) return problem(404, AI_OFF_MESSAGE);
  if (!env.ASSISTANT) return problem(503, "The assistant is not available on this deployment");
  const user = await resolveActingUser(env.DB, principal);
  return { user, thread: assistantThread(env, user.id) };
}

/** POST /api/assistant/turn: a message to the person's thread; the reply streams back as SSE. */
export async function handleTurn(
  request: Request,
  env: AssistantHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "Cross-site request refused");
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const parsed = turnBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, "Expected { text, context? }");
  const { text, context } = parsed.data;
  const start = await c.thread.startTurn({
    text,
    ...(context ? { context: context as AssistantContext } : {}),
  });
  if (!start.ok) return problem(start.status, start.message);
  return new Response(start.stream, {
    headers: { ...SSE_HEADERS, ...(start.threadId ? { "x-thread-id": start.threadId } : {}) },
  });
}

function seqParam(url: URL, name: string): number | undefined {
  const value = Number.parseInt(url.searchParams.get(name) ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** GET /api/assistant/thread[?before=N|from=N]: a window of the thread and the running turn. */
export async function handleState(
  request: Request,
  env: AssistantHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const url = new URL(request.url);
  const beforeSeq = seqParam(url, "before");
  const fromSeq = seqParam(url, "from");
  const state = await c.thread.threadState({
    ...(beforeSeq ? { beforeSeq } : {}),
    ...(fromSeq ? { fromSeq } : {}),
  });
  return json(200, state, { "cache-control": "no-store" });
}

/** GET /api/assistant/thread/stream?after=N: resume the running turn's events. */
export async function handleStream(
  env: AssistantHttpEnv,
  principal: Principal | null,
  after: number,
): Promise<Response> {
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const stream = await c.thread.stream(Number.isFinite(after) ? after : 0);
  if (!stream) return new Response(null, { status: 204 });
  return new Response(stream, { headers: SSE_HEADERS });
}

/** POST /api/assistant/thread/stop: stop the running turn. */
export async function handleStop(
  request: Request,
  env: AssistantHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "Cross-site request refused");
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  return json(200, { stopped: await c.thread.stop() });
}

/** The WebSocket path (handled in src/server/entry.ts, before TanStack Start). */
export const SOCKET_PATH = "/api/assistant/socket";

/** How often an open socket asks again whether the assistant is still on (ADR 1790). */
export const SOCKET_RECHECK_MS = 10_000;

/** What `handleSocket` needs to notice AI being turned off while a window is open. */
export interface SocketRecheck {
  /** The client's environment as it is now, or null once the client is no longer served. */
  current: () => Promise<object | null>;
  /** Tests only; `SOCKET_RECHECK_MS` otherwise. */
  everyMs?: number;
}

/**
 * Closes `socket` once AI is turned off for its client: it holds the environment of the request
 * that opened it, so without this an open window would go on taking messages. A read that fails
 * is tried again next time.
 */
function closeWhenOff(socket: LiveServerSocket, recheck: SocketRecheck): void {
  let closed = false;
  const timer = setInterval(async () => {
    try {
      const now = await recheck.current();
      if (closed || (now && !aiOff(now))) return;
      clearInterval(timer);
      socket.close(1008, AI_OFF_MESSAGE);
    } catch (error) {
      console.error("assistant: could not read whether AI is still on", error);
    }
  }, recheck.everyMs ?? SOCKET_RECHECK_MS);
  timer.unref?.();
  socket.onClose(() => {
    closed = true;
    clearInterval(timer);
  });
}

/**
 * GET /api/assistant/socket (WebSocket upgrade): the person's live connection to their thread.
 * Same-origin only (a cross-site page must not open it with the person's cookies). The web
 * process's HTTP server offers the socket with the request (src/node/upgrade.ts); it is taken here
 * for the signed-in person's thread only. With `recheck` (a many-client host, whose operator can
 * change a client's settings while it runs), it is closed once AI is turned off.
 */
export async function handleSocket(
  request: Request,
  env: AssistantHttpEnv,
  principal: Principal | null,
  recheck?: SocketRecheck,
): Promise<Response> {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return problem(426, "Expected a WebSocket upgrade");
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return problem(403, "Cross-site request refused");
  }
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const accept = takeSocket(request);
  if (!accept) return problem(503, "The assistant's socket is not set up here");
  const url = request.url;
  accept((socket) => {
    if (recheck) closeWhenOff(socket, recheck);
    c.thread.connect(socket, url).catch((error: unknown) => {
      console.error("assistant: a socket could not open", error);
      socket.close(1011, "The assistant failed");
    });
  });
  // Not sent: the socket's handshake is the answer (src/node/upgrade.ts).
  return new Response(null, { status: 204 });
}
