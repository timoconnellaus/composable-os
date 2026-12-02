// /api/build/* (stage 87, ADR 1090): the Build page's way into the business's one builder chat.
// The identity middleware has resolved the Principal; these handlers resolve the CRM user and
// forward to the business's BuilderAgent (`build`), which checks again that the person may build
// (`extensions:manage`). The draft, Undo, Publish and History are operations (build.*), called
// like any other from the page. Framework-free so they are tested directly in workerd.
import type { Principal } from "@composable-os/auth";
import { resolveActingUser } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { getAgentByName } from "agents";
import { z } from "zod";
import { MAX_POINTED, pointedSchema } from "../../lib/point.ts";
import { BUILDER_NAME, type BuilderAgent, type BuilderEnv } from "./agent.ts";

export interface BuilderHttpEnv extends BuilderEnv {
  BUILDER?: DurableObjectNamespace<BuilderAgent>;
}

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

/** The business's builder object, initialised (the Agents SDK's start-up has run). */
export function builderStub(
  namespace: DurableObjectNamespace<BuilderAgent>,
): Promise<DurableObjectStub<BuilderAgent>> {
  return getAgentByName(namespace as never, BUILDER_NAME) as unknown as Promise<
    DurableObjectStub<BuilderAgent>
  >;
}

async function caller(env: BuilderHttpEnv, principal: Principal | null) {
  if (!principal) return problem(401, "Sign in to continue");
  const namespace = env.BUILDER;
  if (!namespace) return problem(503, "The builder is not available on this deployment");
  const user = await resolveActingUser(createCrmDb(env.DB), principal);
  return { user, stub: () => builderStub(namespace) };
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
  const start = await (await c.stub()).startTurn({ userId: c.user.id, ...parsed.data });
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
    const state = await (await c.stub()).chatState(c.user.id);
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
  const stream = await (await c.stub()).stream(c.user.id, Number.isFinite(after) ? after : 0);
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
  return Response.json({ stopped: await (await c.stub()).stop(c.user.id) });
}
