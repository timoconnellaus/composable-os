// The in-app assistant end to end on the Node host (ADR 0030, ADR 0200, ADR 0340; stage 72 step
// 3): /api/assistant/* and the WebSocket over the person's one thread, rows in the client's schema,
// which acts as actor `assistant` through our own MCP server, with the scripted stand-in model
// (AI_FAKE_MODEL). Covers the page context in the tail, the pipeline as for MCP (gate, pending
// actions in the thread's change set, audit), one thread per user that survives the process
// restarting and is shared by two devices (on one web process or two), one writer per thread, an
// interrupted turn, resuming a running turn, a byte-stable prefix across turns, search, delete,
// unread, and erase.

import type { Principal } from "@composable-os/auth";
import {
  type AssistantEvent,
  type AssistantThreadState,
  fakeStandIn,
  invokeByName,
  resolveActingUser,
  type ThreadServerFrame,
} from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { createNotices } from "@composable-os/db/notices";
import { env } from "@composable-os/db/testing/env";
import { afterEach, describe, expect, it } from "vitest";
import {
  type AssistantHttpEnv,
  handleSocket,
  handleState,
  handleStream,
  handleTurn,
} from "../src/server/assistant/http.ts";
import { createAssistantHub, THREAD_CHANNEL } from "../src/server/assistant/hub.ts";
import { tryThreadLock } from "../src/server/assistant/lock.ts";
import { assistantThread } from "../src/server/assistant/thread.ts";
import { runOperation } from "../src/server/operations.ts";
import { openWindow, readEvents } from "./assistant-helpers.ts";
import { rawSql } from "./database.ts";

const ORIGIN = "https://crm.test";
const appEnv = env as unknown as AssistantHttpEnv;
const db = env.DB;

let n = 0;
async function member(role: "member" | "admin" = "member") {
  n += 1;
  const principal: Principal = {
    userId: `auth-${Date.now()}-${n}`,
    email: `assistant-${Date.now()}-${n}@example.com`,
    name: `Assistant tester ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  await rawSql.run("UPDATE core_user SET role = ? WHERE id = ?", role, user.id);
  return { principal, user: { ...user, role } };
}

function human(user: Awaited<ReturnType<typeof member>>["user"]) {
  return { actor: "human" as const, user, origin: { surface: "ui" as const }, db };
}

async function turn(
  principal: Principal,
  body: Record<string, unknown>,
): Promise<{ id: string; events: AssistantEvent[]; status: number }> {
  const response = await handleTurn(
    new Request(`${ORIGIN}/api/assistant/turn`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify(body),
    }),
    appEnv,
    principal,
  );
  const id = response.headers.get("x-thread-id") ?? "";
  if (response.status !== 200) return { id, events: [], status: response.status };
  const events = await readEvents(response);
  return { id: id || ((await state(principal)).id ?? ""), events, status: 200 };
}

async function state(principal: Principal, query = ""): Promise<AssistantThreadState> {
  const response = await handleState(
    new Request(`${ORIGIN}/api/assistant/thread${query}`),
    appEnv,
    principal,
  );
  expect(response.status).toBe(200);
  return (await response.json()) as AssistantThreadState;
}

function replyText(events: AssistantEvent[]): string {
  return events
    .filter((e) => e.type === "text")
    .map((e) => (e as { delta: string }).delta)
    .join("");
}

async function createPerson(user: Awaited<ReturnType<typeof member>>["user"], name: string) {
  return (await invokeByName(
    "person.create",
    { givenName: name, familyName: `Test${Date.now()}` },
    human(user),
  )) as { id: string; displayName: string };
}

/** A device's window on the thread. */
const device = (principal: Principal) => openWindow(principal);

afterEach(() => {
  fakeStandIn.holdTurn = null;
});

describe("the in-app assistant", () => {
  it("answers about the record the person is looking at (context in the tail)", async () => {
    const { principal, user } = await member();
    const ada = await createPerson(user, "Ada");
    const { id, events, status } = await turn(principal, {
      text: "Summarise this person",
      context: { path: `/people/${ada.id}`, record: { object: "person", id: ada.id } },
    });
    expect(status).toBe(200);
    expect(id).toMatch(/^ath_/);
    const call = events.find((e) => e.type === "tool-call");
    expect(call).toMatchObject({ tool: "person_get", input: { id: ada.id } });
    const result = events.find((e) => e.type === "tool-result");
    expect(result).toMatchObject({ isError: false, output: { id: ada.id } });
    expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
    expect(replyText(events)).toContain("Here is what I found about Ada");
    // The person sees only their words, never the tail block.
    expect((await state(principal)).items[0]).toMatchObject({
      kind: "user",
      text: "Summarise this person",
    });
  });

  it("uses exactly the list selection it is given", async () => {
    const { principal } = await member();
    const { events } = await turn(principal, {
      text: "What do these have in common?",
      context: {
        path: "/organisations",
        selection: { object: "organisation", ids: ["org_a1", "org_b2", "org_c3"] },
      },
    });
    expect(replyText(events)).toBe("You selected 3 organisation records: org_a1, org_b2, org_c3.");
  });

  it("acts as actor `assistant` through the pipeline: a gated change waits in its change set", async () => {
    const { principal, user } = await member();
    const grace = await createPerson(user, "Grace");
    const { id, events } = await turn(principal, {
      text: "Delete this person",
      context: { path: `/people/${grace.id}`, record: { object: "person", id: grace.id } },
    });
    const result = events.find((e) => e.type === "tool-result") as Extract<
      AssistantEvent,
      { type: "tool-result" }
    >;
    // Balanced: destructive changes by the assistant go to review.
    expect(result.pending).toMatchObject({ operation: "person.delete" });
    const action = await rawSql.first<{
      actor: string;
      status: string;
      session_id: string;
      set_actor: string;
    }>(
      "SELECT a.actor, a.status, s.session_id, s.actor AS set_actor FROM core_pending_action a JOIN core_change_set s ON s.id = a.change_set_id WHERE a.id = ?",
      result.pending?.actionId,
    );
    // The thread is the assistant's MCP session.
    expect(action).toEqual({
      actor: "assistant",
      status: "pending",
      session_id: id,
      set_actor: "assistant",
    });
    const audit = await rawSql.first<{
      actor: string;
      gate: string;
      outcome: string;
      origin: string;
    }>(
      "SELECT actor, gate_decision AS gate, outcome, origin FROM core_audit WHERE operation = 'person.delete' AND user_id = ? ORDER BY at DESC LIMIT 1",
      user.id,
    );
    expect(audit).toMatchObject({ actor: "assistant", gate: "review", outcome: "review" });
    expect(jsonColumn(audit?.origin ?? "{}")).toEqual({ surface: "assistant", sessionId: id });
    const approved = (await invokeByName(
      "approval.approve",
      {
        actionIds: [result.pending?.actionId],
        // Deleting is high risk: the second button's words (ADR 0345).
        confirm: `Confirm: delete ${grace.displayName}`,
      },
      human(user),
    )) as { results: { status: string }[] };
    expect(approved.results[0]?.status).toBe("applied");
    await expect(invokeByName("person.get", { id: grace.id }, human(user))).rejects.toThrow();
  });

  it("applies an ungated write straight away, audited as the assistant", async () => {
    const { principal, user } = await member();
    const { events } = await turn(principal, { text: "Create a task to send the proposal" });
    const result = events.find((e) => e.type === "tool-result") as Extract<
      AssistantEvent,
      { type: "tool-result" }
    >;
    expect(result).toMatchObject({ tool: "task_create", isError: false });
    expect(result.pending).toBeUndefined();
    const row = await rawSql.first<{ actor: string }>(
      "SELECT actor FROM core_audit WHERE operation = 'task.create' AND user_id = ? ORDER BY at DESC LIMIT 1",
      user.id,
    );
    expect(row?.actor).toBe("assistant");
  });

  it("builds a dashboard widget", async () => {
    const { principal, user } = await member();
    const { events } = await turn(principal, {
      text: "Build a dashboard widget of tasks by status",
    });
    const call = events.find((e) => e.type === "tool-call");
    expect(call).toMatchObject({ tool: "call_operation", input: { name: "dashboard.create" } });
    const dashboards = (await invokeByName("dashboard.list", {}, human(user))) as {
      items: { title: string }[];
    };
    expect(dashboards.items.map((d) => d.title)).toContain("Tasks by status dashboard");
  });

  it("keeps one thread per user that survives the process restarting", async () => {
    const { principal, user } = await member();
    const first = await turn(principal, { text: "Hello" });
    // The process restarts (a deploy): what it held in memory is gone, the thread is still there.
    (appEnv as { ASSISTANT?: unknown }).ASSISTANT = createAssistantHub();
    const second = await turn(principal, { text: "Hello again" });
    expect(second.id).toBe(first.id);
    expect(second.events[0]).toMatchObject({ type: "turn-start", turn: 2 });
    const thread = await state(principal);
    expect(thread.running).toBeNull();
    expect(thread.items.filter((i) => i.kind === "user").map((i) => i.text)).toEqual([
      "Hello",
      "Hello again",
    ]);
    expect(thread.items.filter((i) => i.kind === "assistant")).toHaveLength(2);
    expect(thread.items.every((i) => typeof i.seq === "number")).toBe(true);
    expect(await invokeByName("thread.status", {}, human(user))).toMatchObject({ id: first.id });
    const row = await rawSql.first<{ turns: number }>(
      "SELECT turns FROM core_assistant_thread WHERE id = ?",
      first.id,
    );
    expect(row?.turns).toBe(2);

    // Someone else has their own, empty thread.
    const other = await member();
    expect((await state(other.principal)).items).toEqual([]);
    // No turn running: nothing to resume.
    expect((await handleStream(appEnv, principal, 0)).status).toBe(204);
  });

  it("keeps the prefix byte-stable across turns while the page changes (ADR 0341)", async () => {
    const { principal, user } = await member();
    const ada = await createPerson(user, "Ada");
    await turn(principal, { text: "Hello", context: { path: "/" } });
    await turn(principal, {
      text: "Summarise this person",
      context: { path: `/people/${ada.id}`, record: { object: "person", id: ada.id } },
    });
    await turn(principal, { text: "Thanks", context: { path: "/tasks", title: "Tasks" } });
    const hashes = await assistantThread(appEnv, user.id).prefixHashes();
    expect(hashes).toHaveLength(3);
    expect(hashes[0]?.prefixHash).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(hashes.map((h) => h.prefixHash)).size).toBe(1);
  });

  it("shows the same thread on two devices, live", async () => {
    const { principal } = await member();
    const phone = await device(principal);
    const laptop = await device(principal);
    await phone.next((f) => f.type === "state");
    await laptop.next((f) => f.type === "state");
    laptop.send({ type: "visible", visible: true });
    phone.send({ type: "send", text: "Hello from my phone", context: { path: "/" } });
    // The laptop sees the turn start and end although the phone sent it.
    const start = await laptop.next((f) => f.type === "event" && f.event.type === "turn-start");
    expect(start).toMatchObject({ event: { text: "Hello from my phone" } });
    await laptop.next((f) => f.type === "event" && f.event.type === "turn-end");
    await phone.next((f) => f.type === "event" && f.event.type === "turn-end");
    // The laptop had the chat on screen: the reply arrived already seen.
    const unread = (await phone.next((f) => f.type === "unread")) as Extract<
      ThreadServerFrame,
      { type: "unread" }
    >;
    expect(unread.unread).toBe(0);
    // Both read the same stored thread.
    const mark = laptop.frames.length;
    laptop.send({ type: "sync" });
    const synced = (await laptop.next((f) => f.type === "state", mark)) as Extract<
      ThreadServerFrame,
      { type: "state" }
    >;
    expect(synced.state.items.map((i) => i.kind)).toEqual(["user", "assistant"]);
    expect(JSON.stringify(synced.state.items)).toEqual(
      JSON.stringify((await state(principal)).items),
    );
    phone.close();
    laptop.close();
  });

  it("counts unread replies and clears them when seen", async () => {
    const { principal, user } = await member();
    await turn(principal, { text: "Hello" });
    expect(await invokeByName("thread.status", {}, human(user))).toMatchObject({ unread: 1 });
    expect((await state(principal)).unread).toBe(1);
    const seen = await runOperation(env as never, principal, {
      name: "thread.markSeen",
      input: {},
    });
    expect(seen).toMatchObject({ ok: true, data: { unread: 0 } });
    expect(await invokeByName("thread.status", {}, human(user))).toMatchObject({ unread: 0 });
  });

  it("searches the thread and deletes a message from it and from search", async () => {
    const { principal } = await member();
    await turn(principal, { text: "Has Kestrel sent the NDA back?" });
    await turn(principal, { text: "Remind me to chase the Kestrel NDA on Friday" });
    const search = async (query: string) =>
      (await runOperation(env as never, principal, {
        name: "thread.search",
        input: { query },
      })) as { ok: boolean; data: { hits: { seq: number; role: string; text: string }[] } };
    const hits = (await search("kestrel nda")).data.hits;
    expect(hits.map((h) => h.text)).toEqual([
      "Remind me to chase the Kestrel NDA on Friday",
      "Has Kestrel sent the NDA back?",
    ]);
    const target = hits[1]?.seq ?? 0;
    const deleted = await runOperation(env as never, principal, {
      name: "thread.deleteMessage",
      input: { seq: target },
    });
    expect(deleted).toMatchObject({ ok: true, data: { deleted: [target] } });
    expect((await search("kestrel nda")).data.hits).toHaveLength(1);
    const thread = await state(principal);
    expect(thread.items.find((i) => i.seq === target)).toBeUndefined();
    // A whole reply goes at once.
    const reply = thread.items.find((i) => i.kind === "assistant");
    const gone = await runOperation(env as never, principal, {
      name: "thread.deleteMessage",
      input: { seq: reply?.seq ?? 0 },
    });
    expect(gone).toMatchObject({ ok: true });
    expect((await state(principal)).items.filter((i) => i.kind === "assistant")).toHaveLength(1);
  });

  it("refuses cross-site turns and sockets, and anonymous callers", async () => {
    const { principal } = await member();
    const cross = await handleTurn(
      new Request(`${ORIGIN}/api/assistant/turn`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "https://evil.test" },
        body: JSON.stringify({ text: "hi" }),
      }),
      appEnv,
      principal,
    );
    expect(cross.status).toBe(403);
    const socket = await handleSocket(
      new Request(`${ORIGIN}/api/assistant/socket`, {
        headers: { upgrade: "websocket", origin: "https://evil.test" },
      }),
      appEnv,
      principal,
    );
    expect(socket.status).toBe(403);
    const anonymous = await handleTurn(
      new Request(`${ORIGIN}/api/assistant/turn`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ text: "hi" }),
      }),
      appEnv,
      null,
    );
    expect(anonymous.status).toBe(401);
  });

  it("erasing a person scrubs them from the threads that referenced them", async () => {
    const { principal, user } = await member();
    const admin = await member("admin");
    const family = `Erasable${Date.now()}`;
    const email = `zelda-${Date.now()}@example.com`;
    const zelda = (await invokeByName(
      "person.create",
      { givenName: "Zelda", familyName: family, emails: [{ email }] },
      human(user),
    )) as { id: string };
    const { id } = await turn(principal, {
      text: "Summarise this person",
      context: { path: `/people/${zelda.id}`, record: { object: "person", id: zelda.id } },
    });
    // Another person's thread, about nobody: left alone.
    const bystander = await member();
    await turn(bystander.principal, { text: "Hello" });

    // The once-per-turn bookkeeping indexed what the turn referenced.
    const refs = async (threadId: string) =>
      (
        await rawSql.all<{ ref: string }>(
          "SELECT ref FROM core_assistant_thread_refs WHERE thread_id = ?",
          threadId,
        )
      ).map((r) => r.ref);
    expect(await refs(id)).toContain(zelda.id);
    expect((await refs(id)).some((r) => r.startsWith("email:"))).toBe(true);
    const before = JSON.stringify(await state(principal));
    expect(before).toContain(zelda.id);
    expect(before).toContain("Zelda");
    const untouched = JSON.stringify(await state(bystander.principal));

    const erased = await runOperation(env as never, admin.principal, {
      name: "person.erase",
      input: { id: zelda.id },
    });
    expect(erased).toMatchObject({ ok: true, data: { conversationsScrubbed: 1 } });

    const after = await state(principal);
    const text = JSON.stringify(after);
    for (const gone of [zelda.id, email, "Zelda", family]) expect(text).not.toContain(gone);
    expect(after.items.find((i) => i.kind === "user")).toMatchObject({
      text: "Summarise this person",
    });
    expect(after.items.find((i) => i.kind === "tool")).toMatchObject({
      tool: "person_get",
      input: { erased: true },
      output: "[erased]",
    });
    expect(after.items.find((i) => i.kind === "assistant")?.text).toContain("[erased]");
    // The stored tail block (page context naming her) is scrubbed too: search cannot find her.
    const found = (await runOperation(env as never, principal, {
      name: "thread.search",
      input: { query: "Zelda" },
    })) as unknown as { data: { hits: unknown[] } };
    expect(found.data.hits).toEqual([]);
    expect(await refs(id)).toEqual([]);
    expect(JSON.stringify(await state(bystander.principal))).toBe(untouched);
  });

  it("streams a turn to two windows held by two web processes (stage 72 criterion 2)", async () => {
    const { principal } = await member();
    // A second web process: its own threads, hearing the first's turns on its listening connection.
    const other = createAssistantHub();
    const otherEnv = { ...appEnv, ASSISTANT: other } as AssistantHttpEnv;
    const hyperdrive = (env as unknown as { HYPERDRIVE: { connectionString: string } }).HYPERDRIVE;
    const notices = createNotices({ connectionString: hyperdrive.connectionString });
    const stop = await notices.listen(THREAD_CHANNEL, (payload) => other.notice(payload));
    try {
      const here = await openWindow(principal);
      const there = await openWindow(principal, { on: otherEnv });
      await here.next((f) => f.type === "state");
      await there.next((f) => f.type === "state");
      here.send({ type: "send", text: "Hello from this window", context: { path: "/" } });
      const start = await there.next((f) => f.type === "event" && f.event.type === "turn-start");
      expect(start).toMatchObject({ event: { text: "Hello from this window" } });
      await here.next((f) => f.type === "event" && f.event.type === "turn-end");
      await there.next((f) => f.type === "event" && f.event.type === "turn-end");
      const text = (frames: ThreadServerFrame[]) =>
        frames
          .map((f) => (f.type === "event" && f.event.type === "text" ? f.event.delta : ""))
          .join("");
      expect(text(here.frames).length).toBeGreaterThan(0);
      expect(text(there.frames)).toBe(text(here.frames));
      // Each event once, in order, on the other process too.
      const seqs = there.frames.flatMap((f) => (f.type === "event" ? [f.event.seq] : []));
      expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
      expect(new Set(seqs).size).toBe(seqs.length);
      // The unread count after the turn reaches the other process's window as well.
      await there.next((f) => f.type === "unread");
      // A notice carries ids and counts: the stored events are the thread's, read from the table.
      here.close();
      there.close();
    } finally {
      await stop();
      await notices.close();
    }
  });

  it("refuses a second message while a turn runs anywhere, and frees the thread when its process dies (criterion 3)", async () => {
    const { principal, user } = await member();
    await turn(principal, { text: "Hello" });
    // Another web process holds the thread's lock: its turn is running.
    const held = await tryThreadLock(env.DB, `assistant:${user.id}`);
    expect(held).not.toBeNull();
    const refused = await handleTurn(
      new Request(`${ORIGIN}/api/assistant/turn`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ text: "Me too" }),
      }),
      appEnv,
      principal,
    );
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("A reply is still being written");
    // That process dies mid-turn: its connection closes and the lock goes with it, leaving the
    // turn `running` in the table.
    await rawSql.run(
      "INSERT INTO core_assistant_turn (user_id, turn, status, started_at) VALUES (?, 2, 'running', ?)",
      user.id,
      new Date().toISOString(),
    );
    expect((await state(principal)).running).toMatchObject({ turn: 2 });
    await held?.release();
    const after = await state(principal);
    expect(after.running).toBeNull();
    expect(after.items.find((i) => i.kind === "error")).toMatchObject({
      turn: 2,
      message: "This reply was interrupted. Ask again to continue.",
    });
    // The thread is free again: the next message is answered.
    const next = await turn(principal, { text: "Hello again" });
    expect(next.events[0]).toMatchObject({ type: "turn-start", turn: 3 });
    expect(next.events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
  });

  it("resumes a running turn's stream from where it stopped (criterion 4)", async () => {
    const { principal } = await member();
    let release = () => {};
    fakeStandIn.holdTurn = new Promise<void>((resolve) => {
      release = resolve;
    });
    const started = await handleTurn(
      new Request(`${ORIGIN}/api/assistant/turn`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ text: "Hello" }),
      }),
      appEnv,
      principal,
    );
    expect(started.status).toBe(200);
    // A reload mid-turn: the thread says what is running, and the stream resumes after it.
    const running = await state(principal);
    expect(running.running).toMatchObject({ lastSeq: 1 });
    const resumed = await handleStream(appEnv, principal, running.running?.lastSeq ?? 0);
    expect(resumed.status).toBe(200);
    release();
    const events = await readEvents(resumed);
    expect(events[0]?.seq).toBe(2);
    expect(events.at(-1)).toMatchObject({ type: "turn-end", status: "done" });
    const all = await readEvents(started);
    expect(all.slice(1).map((e) => e.seq)).toEqual(events.map((e) => e.seq));
  });
});
