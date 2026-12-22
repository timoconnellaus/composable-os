// The assistant thread's messages as rows (stage 72 step 2, ADR 1310): PostgresMessageStore passes
// agent-core's message store cases on a real Postgres (criteria 1 and 5), keeps each person's
// thread apart, and refuses a second writer that raced the first rather than interleaving.
import { describeMessageStore } from "@composable-os/agent-core/testing";
import { describe, expect, it } from "vitest";
import { newId, PostgresMessageStore } from "../src/index.ts";
import { db, rawSql } from "./database.ts";

/** A person of their own, so each case starts from an empty thread. */
async function person(): Promise<string> {
  const id = newId("user");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, 'Staff', ?, true, ?, ?, 'member')",
    id,
    `${id}@example.com`,
    now,
    now,
  );
  return id;
}

describeMessageStore("on Postgres", async () => new PostgresMessageStore(db, await person()));

describe("the thread's rows", () => {
  const words = (text: string) => [{ type: "text" as const, text }];

  it("keeps each person's thread apart: their own numbers, lists and search", async () => {
    const ada = new PostgresMessageStore(db, await person());
    const bo = new PostgresMessageStore(db, await person());
    await ada.append([{ turn: 1, role: "user", via: "text", parts: words("Kestrel for Ada") }]);
    const [first] = await bo.append([
      { turn: 1, role: "user", via: "text", parts: words("Kestrel for Bo") },
    ]);
    expect(first?.seq).toBe(1);
    expect((await ada.search("kestrel")).map((h) => h.text)).toEqual(["Kestrel for Ada"]);
    expect((await bo.list()).map((m) => m.parts)).toEqual([words("Kestrel for Bo")]);
    await ada.delete([1], "2026-12-15T00:00:00.000Z");
    expect((await bo.get(1))?.deletedAt).toBeUndefined();
  });

  it("refuses a second writer's message with the same number", async () => {
    const userId = await person();
    const one = new PostgresMessageStore(db, userId);
    await one.append([{ turn: 1, role: "user", via: "text", parts: words("first") }]);
    // Another writer that read the same last seq: the key refuses it.
    await expect(
      rawSql.run(
        "INSERT INTO core_assistant_message (user_id, seq, turn, role, via, parts, created_at) VALUES (?, 1, 1, 'user', 'text', '[]', now())",
        userId,
      ),
    ).rejects.toThrow();
    expect((await one.list()).map((m) => m.seq)).toEqual([1]);
  });

  it("goes with the person's account", async () => {
    const userId = await person();
    const store = new PostgresMessageStore(db, userId);
    await store.append([{ turn: 1, role: "user", via: "text", parts: words("gone soon") }]);
    await rawSql.run("DELETE FROM core_user WHERE id = ?", userId);
    expect(await store.lastSeq()).toBe(0);
  });
});
