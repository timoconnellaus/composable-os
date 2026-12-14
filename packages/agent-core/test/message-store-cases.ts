// The behaviour every message store has (stage 72 step 2): agent-core runs it against
// `MemoryMessageStore`, and core against `PostgresMessageStore` on a real Postgres, so the two
// cannot drift. The search cases are the queries the SQLite store (FTS5) answered in its tests;
// each store must return the same messages for them (stage 72, criterion 5).
//
// Exported as `@composable-os/agent-core/testing` (a test file: it imports vitest, so only tests
// load it).
import type { A2uiPart } from "@composable-os/agent-a2ui";
import { describe, expect, it } from "vitest";
import type { MessageStore } from "../src/store.ts";
import type { NewMessage } from "../src/thread.ts";

const words = (text: string): NewMessage["parts"] => [{ type: "text", text }];

const card: A2uiPart = {
  type: "a2ui",
  source: "model",
  document: { a2ui: 1, root: { type: "heading", text: "Your tasks" } },
  fallback: "1. Call Ada",
};

/** The three messages most cases start from: two turns about the Kestrel NDA. */
const KESTREL: NewMessage[] = [
  { turn: 1, role: "user", via: "text", parts: words("Has Kestrel sent the NDA?") },
  { turn: 1, role: "assistant", via: "text", parts: words("Not yet.") },
  { turn: 2, role: "user", via: "voice", parts: words("Chase the Kestrel NDA Friday") },
];

/**
 * The cases, against a new empty store from `make` each time. `name` says which store; `make` may
 * return a store over a thread of its own (a new person) so cases do not see each other's rows.
 */
export function describeMessageStore(name: string, make: () => Promise<MessageStore>): void {
  describe(`the message store: ${name}`, () => {
    it("stores, lists, deletes and searches messages", async () => {
      const store = await make();
      const stored = await store.append(KESTREL);
      expect(stored.map((m) => m.seq)).toEqual([1, 2, 3]);
      expect(await store.lastSeq()).toBe(3);
      expect(await store.lastTurn()).toBe(2);
      expect((await store.search("kestrel nda")).map((h) => h.seq)).toEqual([3, 1]);
      expect((await store.search("kest")).map((h) => h.seq)).toEqual([3, 1]);
      await store.delete([3], "2026-11-06T00:00:00.000Z");
      expect((await store.search("kestrel")).map((h) => h.seq)).toEqual([1]);
      expect((await store.list()).map((m) => m.seq)).toEqual([1, 2]);
      const all = await store.list({ includeDeleted: true });
      expect(all.at(-1)?.parts).toEqual([]);
      expect(all.at(-1)?.deletedAt).toBe("2026-11-06T00:00:00.000Z");
      expect((await store.list({ limit: 1 })).map((m) => m.seq)).toEqual([2]);
      expect((await store.list({ afterSeq: 0, limit: 1 })).map((m) => m.seq)).toEqual([1]);
    });

    it("starts empty", async () => {
      const store = await make();
      expect(await store.lastSeq()).toBe(0);
      expect(await store.lastTurn()).toBe(0);
      expect(await store.list()).toEqual([]);
      expect(await store.get(1)).toBeNull();
      expect(await store.search("anything")).toEqual([]);
    });

    it("keeps what it was given: parts, via, playout and the time", async () => {
      const store = await make();
      const [first] = await store.append([
        {
          turn: 1,
          role: "assistant",
          via: "voice",
          parts: [{ type: "text", text: "Booked for Friday." }],
          playout: { state: "spoken" },
          createdAt: "2026-11-06T01:02:03.000Z",
        },
      ]);
      expect(first).toMatchObject({ seq: 1, createdAt: "2026-11-06T01:02:03.000Z" });
      expect(await store.get(1)).toEqual({
        seq: 1,
        turn: 1,
        role: "assistant",
        via: "voice",
        parts: [{ type: "text", text: "Booked for Friday." }],
        playout: { state: "spoken" },
        createdAt: "2026-11-06T01:02:03.000Z",
      });
    });

    it("lists a window: after a seq oldest first, before a seq the newest", async () => {
      const store = await make();
      await store.append(
        Array.from({ length: 6 }, (_, i) => ({
          turn: i + 1,
          role: "user" as const,
          via: "text" as const,
          parts: words(`message ${i + 1}`),
        })),
      );
      expect((await store.list({ afterSeq: 2 })).map((m) => m.seq)).toEqual([3, 4, 5, 6]);
      expect((await store.list({ afterSeq: 2, limit: 2 })).map((m) => m.seq)).toEqual([3, 4]);
      expect((await store.list({ beforeSeq: 5, limit: 2 })).map((m) => m.seq)).toEqual([3, 4]);
      expect((await store.list({ afterSeq: 1, beforeSeq: 4 })).map((m) => m.seq)).toEqual([2, 3]);
      expect((await store.list({ limit: 3 })).map((m) => m.seq)).toEqual([4, 5, 6]);
    });

    it("reads a turn with its deleted messages", async () => {
      const store = await make();
      await store.append(KESTREL);
      await store.delete([2], "2026-11-06T00:00:00.000Z");
      const turn = await store.turn(1);
      expect(turn.map((m) => m.seq)).toEqual([1, 2]);
      expect(turn[1]?.deletedAt).toBe("2026-11-06T00:00:00.000Z");
      expect(await store.turn(3)).toEqual([]);
    });

    it("reindexes a message whose parts are replaced (an erase redacting it)", async () => {
      const store = await make();
      await store.append(KESTREL);
      await store.replace(1, words("Has [redacted] sent the NDA?"));
      expect((await store.get(1))?.parts).toEqual(words("Has [redacted] sent the NDA?"));
      expect((await store.search("kestrel")).map((h) => h.seq)).toEqual([3]);
      expect((await store.search("redacted")).map((h) => h.seq)).toEqual([1]);
    });

    it("records what was heard of a spoken message, but not of a deleted one", async () => {
      const store = await make();
      await store.append(KESTREL);
      await store.setPlayout(2, { state: "partly_spoken", unsaid: "yet." });
      expect((await store.get(2))?.playout).toEqual({ state: "partly_spoken", unsaid: "yet." });
      await store.delete([2], "2026-11-06T00:00:00.000Z");
      expect((await store.get(2))?.playout).toBeUndefined();
      await store.setPlayout(2, { state: "spoken" });
      expect((await store.get(2))?.playout).toBeUndefined();
    });

    it("indexes a card's fallback, so search finds it", async () => {
      const store = await make();
      await store.append([{ turn: 1, role: "assistant", via: "routine", parts: [card] }]);
      expect((await store.search("Ada", 5)).map((h) => h.text)).toEqual(["1. Call Ada"]);
    });

    it("does not index a tool's result, only the words people read", async () => {
      const store = await make();
      await store.append([
        {
          turn: 1,
          role: "tool",
          via: "text",
          parts: [
            {
              type: "tool-result",
              toolCallId: "c1",
              toolName: "lookup",
              output: { type: "text", value: "Kestrel Holdings" },
            },
          ],
        },
        { turn: 1, role: "assistant", via: "text", parts: words("Kestrel Holdings is a client.") },
      ]);
      expect((await store.search("kestrel")).map((h) => h.seq)).toEqual([2]);
    });

    it("matches every term as a prefix, and nothing the query could inject", async () => {
      const store = await make();
      await store.append([
        { turn: 1, role: "user", via: "text", parts: words("Email ada@example.com about OR-12") },
        { turn: 1, role: "assistant", via: "text", parts: words("Sent to Ada.") },
      ]);
      expect((await store.search("ada")).map((h) => h.seq)).toEqual([2, 1]);
      expect((await store.search("exam")).map((h) => h.seq)).toEqual([1]);
      expect((await store.search("ada sent")).map((h) => h.seq)).toEqual([2]);
      expect((await store.search('ada" OR "x')).map((h) => h.seq)).toEqual([]);
      expect((await store.search("or 12")).map((h) => h.seq)).toEqual([1]);
      expect(await store.search("  ?! ")).toEqual([]);
    });

    it("finds words with or without their accents", async () => {
      const store = await make();
      await store.append([
        { turn: 1, role: "user", via: "text", parts: words("Lunch at the Café Zoë") },
      ]);
      expect((await store.search("cafe")).map((h) => h.seq)).toEqual([1]);
      expect((await store.search("zoë")).map((h) => h.seq)).toEqual([1]);
    });

    it("returns the newest hits first, at most the limit, with an excerpt", async () => {
      const store = await make();
      const long = `${"Filler words before. ".repeat(30)}The Kestrel contract ${"and after. ".repeat(40)}`;
      await store.append([
        { turn: 1, role: "user", via: "text", parts: words("Kestrel one") },
        { turn: 2, role: "user", via: "text", parts: words("Kestrel two") },
        { turn: 3, role: "assistant", via: "text", parts: words(long) },
      ]);
      const hits = await store.search("kestrel", 2);
      expect(hits.map((h) => [h.seq, h.turn, h.role])).toEqual([
        [3, 3, "assistant"],
        [2, 2, "user"],
      ]);
      expect(hits[0]?.text.length).toBeLessThanOrEqual(302);
      expect(hits[0]?.text).toContain("Kestrel contract");
      expect(hits[0]?.text.startsWith("…")).toBe(true);
      expect(typeof hits[0]?.createdAt).toBe("string");
    });
  });
}
