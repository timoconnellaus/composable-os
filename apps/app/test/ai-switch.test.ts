// ADR 1800: COS_AI turns AI off for a client or a whole fleet. Off, the server refuses every
// address of the assistant and of the builder's chat, whatever the page that called it showed,
// and reaches no provider for models, speech or the judge. On (or not said), all of it answers as
// before.
import type { Principal } from "@composable-os/auth";
import {
  AI_OFF_MESSAGE,
  judgeHasKey,
  type RoutineDeliveryMessage,
  resolveActingUser,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { aiEnvView, judgeOf } from "../src/server/ai.ts";
import {
  type AssistantHttpEnv,
  handleSocket,
  handleState,
  handleStop,
  handleStream,
  handleTurn,
} from "../src/server/assistant/http.ts";
import { createAssistantHub } from "../src/server/assistant/hub.ts";
import { routineDeliveryKind } from "../src/server/assistant/routines.ts";
import { speechProviders } from "../src/server/assistant/voice.ts";
import {
  type BuilderHttpEnv,
  handleBuildChat,
  handleBuildStop,
  handleBuildStream,
  handleBuildTurn,
} from "../src/server/build/http.ts";
import { createBuilderHub } from "../src/server/build/hub.ts";
import { runOperation } from "../src/server/operations.ts";
import { openWindow } from "./assistant-helpers.ts";
import { rawSql } from "./database.ts";

const ORIGIN = "https://crm.test";
type AppEnv = AssistantHttpEnv & BuilderHttpEnv;
const withAi = (COS_AI?: string) =>
  ({ ...(env as object), ...(COS_AI === undefined ? {} : { COS_AI }) }) as unknown as AppEnv;

let n = 0;
async function owner(): Promise<Principal> {
  n += 1;
  const principal: Principal = {
    userId: `auth-ai-switch-${Date.now()}-${n}`,
    email: `ai-switch-${Date.now()}-${n}@example.com`,
    name: `Owner ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(env.DB, principal);
  await rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", user.id);
  return principal;
}

const post = (path: string, body: unknown) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify(body),
  });

const messageOf = async (response: Response) =>
  ((await response.json()) as { error: { message: string } }).error.message;

const rowsOf = async () =>
  (
    await rawSql.all<{ n: number }>(
      "SELECT (SELECT count(*)::int FROM core_build_message) + (SELECT count(*)::int FROM core_build_turn) AS n",
    )
  )[0]?.n;

/**
 * No builder turn finishes until it is let go, so a message sent meanwhile always finds one
 * running. The stand-in model can answer before the next request is in.
 */
function unfinishedTurns() {
  let finish = () => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const ends = new WeakSet<object>();
  const query = env.DB.query.withPlugin({
    transformQuery: ({ node, queryId }) => {
      // The turn's last write: how it ended.
      if (node.kind === "UpdateQueryNode" && JSON.stringify(node.table).includes("core_build_turn"))
        ends.add(queryId);
      return node;
    },
    transformResult: async ({ result, queryId }) => {
      if (ends.has(queryId)) await finished;
      return result;
    },
  });
  // The handle itself, as the builder's lock is taken on it.
  const spy = vi.spyOn(env.DB, "query", "get").mockReturnValue(query);
  onTestFinished(() => {
    finish();
    spy.mockRestore();
  });
  return finish;
}

describe("with AI off", () => {
  it.each(["off", "OFF", "no"])(
    "COS_AI=%s: every assistant and builder address is refused, for the owner too",
    async (value) => {
      const off = withAi(value);
      const principal = await owner();
      const before = await rowsOf();
      const responses = [
        await handleTurn(post("/api/assistant/turn", { text: "Hello" }), off, principal),
        await handleState(new Request(`${ORIGIN}/api/assistant/thread`), off, principal),
        await handleStream(off, principal, 0),
        await handleStop(post("/api/assistant/thread/stop", {}), off, principal),
        await handleSocket(
          new Request(`${ORIGIN}/api/assistant/socket`, { headers: { upgrade: "websocket" } }),
          off,
          principal,
        ),
        await handleBuildChat(off, principal),
        await handleBuildTurn(post("/api/build/turn", { text: "Add a dashboard" }), off, principal),
        await handleBuildStream(off, principal, 0),
        await handleBuildStop(post("/api/build/chat/stop", {}), off, principal),
      ];
      for (const response of responses) {
        expect(response.status).toBe(404);
        expect(await messageOf(response)).toBe(AI_OFF_MESSAGE);
      }
      expect(await rowsOf()).toBe(before);
    },
  );

  it("asks who is calling first: signed out is still 401", async () => {
    const response = await handleState(
      new Request(`${ORIGIN}/api/assistant/thread`),
      withAi("off"),
      null,
    );
    expect(response.status).toBe(401);
  });

  it("closes a window already open once it is turned off, and not before", async () => {
    let now: object | null = withAi("on");
    let reads = 0;
    const hub = createAssistantHub({
      current: async () => {
        reads += 1;
        if (reads === 2) throw new Error("the registry could not be read");
        return now;
      },
    });
    const on = { ...withAi("on"), ASSISTANT: hub } as AppEnv;
    const window = await openWindow(await owner(), { on, recheckMs: 10 });
    await vi.waitFor(() => expect(reads).toBeGreaterThan(3));
    expect(window.closed).toBeNull();
    now = withAi("off");
    await vi.waitFor(() => expect(window.closed).toEqual({ code: 1008, reason: AI_OFF_MESSAGE }));
    // Closed, it asks no more; a client no longer served is closed the same way.
    const after = reads;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(reads).toBeLessThanOrEqual(after + 1);
    now = null;
    const gone = await openWindow(await owner(), { on, recheckMs: 10 });
    await vi.waitFor(() => expect(gone.closed).not.toBeNull());
  });

  it.each(["off", "on", "gone"])(
    "a builder message that waited runs on the setting of now: %s",
    async (then) => {
      const principal = await owner();
      let now: object | null = null;
      const asked: string[] = [];
      const hub = createBuilderHub({
        current: async (scope) => {
          asked.push(scope);
          return now;
        },
      });
      const letFinish = unfinishedTurns();
      const on = { ...withAi("on"), BUILDER: hub } as AppEnv;
      now = then === "gone" ? null : { ...withAi(then), BUILDER: hub };
      const entry = hub.entry("single");
      const text = `Waited ${then} ${Date.now()}`;
      const first = await handleBuildTurn(
        post("/api/build/turn", { text: `First ${text}` }),
        on,
        principal,
      );
      expect(first.status).toBe(200);
      const second = await handleBuildTurn(
        post("/api/build/turn", { text }),
        on,
        principal,
      ).finally(letFinish);
      expect(second.status).toBe(202);
      await first.text();
      await vi.waitFor(() => {
        expect(asked).toEqual(["single"]);
        expect(entry.waiting).toEqual([]);
      });
      const turns = async () =>
        rawSql.all<{ status: string; error: string | null }>(
          "SELECT t.status, t.error FROM core_build_turn t JOIN core_build_message m ON m.turn = t.turn AND m.role = 'user' WHERE m.parts::text LIKE ?",
          `%"${text}"%`,
        );
      if (then === "gone") {
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(await turns()).toEqual([]);
        return;
      }
      await vi.waitFor(async () => {
        const [turn] = await turns();
        expect(turn).toMatchObject(
          then === "on" ? { status: "done" } : { status: "error", error: AI_OFF_MESSAGE },
        );
      });
    },
  );

  it("has no speech provider and no judge, whatever keys are set", () => {
    const keys = { AI_KEY_ASSEMBLYAI: "k", TYPESAFE_API_KEY: "k" };
    expect(speechProviders({ ...keys, COS_AI: "off" })).toBeNull();
    expect(speechProviders({ ...keys, COS_AI: "on" })).not.toBeNull();
    expect(judgeHasKey(judgeOf({ ...withAi("off"), ...keys }, env.DB))).toBe(false);
    expect(judgeHasKey(judgeOf({ ...withAi("on"), ...keys }, env.DB))).toBe(true);
    expect(aiEnvView({ ...withAi("off"), ...keys, AI_BEDROCK: "true" })).toMatchObject({
      COS_AI: "off",
    });
  });

  it("drops a routine's message rather than making it", async () => {
    const principal = await owner();
    const user = await resolveActingUser(env.DB, principal);
    const acked: string[] = [];
    const payload: RoutineDeliveryMessage = {
      v: 1,
      routineId: "none",
      runId: "arn_ai_off",
      userId: user.id,
    };
    await routineDeliveryKind(withAi("off")).handle({
      kind: "routine-delivery",
      jobs: [
        {
          id: "job_1",
          kind: "routine-delivery",
          key: null,
          payload,
          attempts: 1,
          ack: () => acked.push("job_1"),
          retry: () => acked.push("retried"),
        },
      ],
      ackAll: () => {},
      retryAll: () => {},
    });
    expect(acked).toEqual(["job_1"]);
  });

  it("tells the screens: no assistant or AI page in the menu, and AI off", async () => {
    const principal = await owner();
    const ask = async (value: string) => {
      const run = async (name: string) => {
        const out = await runOperation(withAi(value) as never, principal, { name, input: {} });
        if (!out.ok) throw new Error(out.error.message);
        return out.data;
      };
      return {
        leftOut: ((await run("places.mine")) as { leftOut: string[] }).leftOut,
        ai: ((await run("access.mine")) as { ai: boolean }).ai,
      };
    };
    const off = await ask("off");
    expect(off.ai).toBe(false);
    expect(off.leftOut).toEqual(expect.arrayContaining(["/assistant", "/settings/ai"]));
    const on = await ask("on");
    expect(on.ai).toBe(true);
    expect(on.leftOut).not.toContain("/assistant");
  });
});

describe("with AI on", () => {
  it.each([undefined, "", "on"])(
    "COS_AI=%s: the assistant and the builder answer",
    async (value) => {
      const on = withAi(value);
      const principal = await owner();
      const thread = await handleState(
        new Request(`${ORIGIN}/api/assistant/thread`),
        on,
        principal,
      );
      expect(thread.status).toBe(200);
      expect((await handleBuildChat(on, principal)).status).toBe(200);
    },
  );
});
