// /api/build/* (stage 87, ADR 1090): the Build page's way into the business's one builder chat.
// The identity middleware has resolved the Principal; these handlers resolve the CRM user and
// act on the business's one builder chat (chat.ts, rows since stage 72 step 3), which checks again
// that the person may build (`extensions:manage`). The draft, Undo, Publish and History are
// operations (build.*), called like any other from the page. Framework-free so they are tested
// directly.
import type { Principal } from "@composable-os/auth";
import {
  AI_OFF_MESSAGE,
  aiOff,
  BUILD_OFF_MESSAGE,
  productHasBuild,
  resolveActingUser,
} from "@composable-os/core";
import { z } from "zod";
import { MAX_POINTED, pointedSchema } from "../../lib/point.ts";
import { type BuildChat, type BuilderEnv, buildChat } from "./chat.ts";

export type BuilderHttpEnv = BuilderEnv;

const turnBody = z.object({
  text: z.string().trim().min(1).max(20_000),
  context: z.string().max(4_000).optional(),
  /** What the person pointed at in the preview (step 6): names, for the turn's tail. */
  pointed: z.array(pointedSchema).max(MAX_POINTED).optional(),
});

const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-store",
  "x-accel-buffering": "no",
};

function problem(status: number, message: string): Response {
  return Response.json({ error: { message } }, { status });
}

/** Writes are same-origin only (the server-function CSRF rule, for plain routes). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  return origin === new URL(request.url).origin;
}

async function caller(
  env: BuilderHttpEnv,
  principal: Principal | null,
): Promise<{ user: { id: string }; chat: BuildChat } | Response> {
  if (!principal) return problem(401, "Sign in to continue");
  if (!env.BUILDER) return problem(503, "The builder is not available on this deployment");
  // The product's to turn off (ADR 1420): the address answers as one that does not exist.
  if (!productHasBuild()) return problem(404, BUILD_OFF_MESSAGE);
  // The builder is a chat with a model, so the AI switch (ADR 1800) turns it off too.
  if (aiOff(env)) return problem(404, AI_OFF_MESSAGE);
  const user = await resolveActingUser(env.DB, principal);
  return { user, chat: buildChat(env) };
}

/** POST /api/build/turn: a message to the builder; the reply streams back as SSE. */
export async function handleBuildTurn(
  request: Request,
  env: BuilderHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "Cross-site request refused");
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const parsed = turnBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return problem(400, "Expected { text, context?, pointed? }");
  const start = await c.chat.startTurn({ userId: c.user.id, ...parsed.data });
  if (!start.ok) return problem(start.status, start.message);
  if (!start.stream) return Response.json({ queued: true }, { status: 202 });
  return new Response(start.stream, { headers: SSE_HEADERS });
}

/** GET /api/build/chat: the chat, its running turn and the messages waiting for it. */
export async function handleBuildChat(
  env: BuilderHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  try {
    const state = await c.chat.chatState(c.user.id);
    return Response.json(state, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return problem(403, error instanceof Error ? error.message : "Not allowed");
  }
}

/** GET /api/build/chat/stream?after=N: resume the running turn's events. */
export async function handleBuildStream(
  env: BuilderHttpEnv,
  principal: Principal | null,
  after: number,
): Promise<Response> {
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  const stream = await c.chat.stream(c.user.id, Number.isFinite(after) ? after : 0);
  if (!stream) return new Response(null, { status: 204 });
  return new Response(stream, { headers: SSE_HEADERS });
}

/** POST /api/build/chat/stop: stop the running turn. */
export async function handleBuildStop(
  request: Request,
  env: BuilderHttpEnv,
  principal: Principal | null,
): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "Cross-site request refused");
  const c = await caller(env, principal);
  if (c instanceof Response) return c;
  return Response.json({ stopped: await c.chat.stop(c.user.id) });
}
