// Stage 36 step 1 (ADR 0740, acceptance criterion 15): what the inbox's reads cost. The inbox's
// list and a conversation's read are each a fixed number of statements however many conversations
// and messages there are, and an erase of a Person with a long history of conversations stays a
// handful of statements, each binding one list (D1: 1,000 statements per invocation, 100 bound
// variables per statement; the local runtime enforces neither).
import { jsonList } from "@composable-os/db";
import { sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { newConversationStatement } from "../src/inbox/index.ts";
import { type ActingUser, invoke } from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { createPerson } from "./fixtures.ts";
import { context, createUser, db } from "./helpers.ts";

/** Statements on both runs (a batch counts each of its statements); D1's rows_read on D1 only. */
const meter = meterDatabase();

let admin: ActingUser;
let member: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
});

/** `count` conversations with the Person, each with `messages` inbound emails, written in SQL. */
async function seed(personId: string, count: number, messages: number) {
  const ids: string[] = [];
  const now = new Date().toISOString();
  for (let i = 0; i < count; i++) {
    const created = await newConversationStatement(db.query, {
      channel: "email",
      personId,
      subject: `Question ${i}`,
      now,
    });
    await db.batch([created.statement]);
    ids.push(created.id);
  }
  for (const id of ids) {
    // Message i is i minutes old; nine rows a statement keeps under D1's 100 bound values.
    const rows = Array.from({ length: messages }, (_, n) => ({
      id: `act_${id}_${n + 1}`,
      type: "email" as const,
      subject: "Re",
      body: `Message ${n + 1}`,
      payload: JSON.stringify({ direction: "inbound" }),
      occurred_at: new Date(Date.now() - (n + 1) * 60_000).toISOString(),
      author_actor: "system" as const,
      created_at: now,
      updated_at: now,
      conversation_id: id,
    }));
    const inserts = [];
    for (let i = 0; i < rows.length; i += 9) {
      inserts.push(db.query.insertInto("core_activity").values(rows.slice(i, i + 9)));
    }
    await db.batch(inserts);
    await rawSql.run(
      `INSERT INTO core_activity_links (activity_id, object_type, record_id)
       SELECT id, 'person', ? FROM core_activity WHERE conversation_id = ?`,
      personId,
      id,
    );
  }
  return ids;
}

async function cost<T>(run: () => Promise<T>): Promise<{ statements: number; result: T }> {
  meter.reset();
  const result = await run();
  return { statements: meter.statements, result };
}

describe("the inbox's cost", () => {
  it("lists the inbox in the same statements for 2 conversations as for 60", async () => {
    const few = await createPerson(member);
    const many = await createPerson(member);
    await seed(few.id, 2, 1);
    await seed(many.id, 60, 1);
    const list = (personId: string) =>
      cost(() =>
        invoke("inbox.list", { personId, limit: 100 }, { ...context(member), db: meter.db }),
      );
    const small = await list(few.id);
    const large = await list(many.id);
    expect(small.result.items).toHaveLength(2);
    expect(large.result.items).toHaveLength(60);
    expect(large.statements).toBe(small.statements);
    expect(small.statements).toBeGreaterThan(0);
    expect(large.statements).toBeLessThanOrEqual(6);
  });

  it("a page of the inbox walks its sort index: 300 open conversations cost what 20 do", async () => {
    // Review of PR #381, finding 5: the list sorted every open conversation in a temporary
    // B-tree; it now reads the page's rows from the sort index and stops.
    const page = async () => {
      meter.reset();
      const out = await invoke(
        "inbox.list",
        { view: "unassigned", limit: 10 },
        { ...context(member), db: meter.db },
      );
      return { rows: meter.rowsRead, statements: meter.statements, items: out.items.length };
    };
    const people = await Promise.all([1, 2, 3].map(() => createPerson(member)));
    await seed(people[0]?.id as string, 20, 1);
    const small = await page();
    for (const p of people.slice(1)) await seed(p.id, 140, 1);
    const large = await page();
    expect(small.items).toBe(10);
    expect(large.items).toBe(10);
    expect(large.statements).toBe(small.statements);
    if (large.rows !== null && small.rows !== null) {
      expect(large.rows - small.rows).toBeLessThan(40);
    }
  });

  it("reads a conversation in the same statements for 1 message as for 400", async () => {
    const person = await createPerson(member);
    const [short, long] = await seed(person.id, 2, 1).then(async ([a]) => [
      a as string,
      ...(await seed(person.id, 1, 400)),
    ]);
    const get = (id: string) =>
      cost(() => invoke("conversation.get", { id }, { ...context(member), db: meter.db }));
    const small = await get(short as string);
    const large = await get(long as string);
    expect(small.result.messages).toHaveLength(1);
    expect(large.result.messages).toHaveLength(100);
    expect(large.result.earlierCursor).not.toBeNull();
    expect(large.statements).toBe(small.statements);
    expect(small.statements).toBeGreaterThan(0);
    expect(large.statements).toBeLessThanOrEqual(8);
  });

  it("erases a Person with 1,200 messages in a bounded batch", async () => {
    // Against a Person with one message: the 1,200 messages add the erase's chunks of bound ids
    // (at most 100 a statement), never a statement per message; the rest is the same for both.
    const one = await createPerson(member);
    await seed(one.id, 1, 1);
    const small = await cost(() =>
      invoke("person.erase", { id: one.id }, { ...context(admin), db: meter.db }),
    );
    const person = await createPerson(member);
    const ids = await seed(person.id, 12, 100);
    const erase = await cost(() =>
      invoke("person.erase", { id: person.id }, { ...context(admin), db: meter.db }),
    );
    expect(small.statements).toBeGreaterThan(0);
    expect(erase.statements - small.statements).toBeLessThan(1_200 / 10);
    expect(Math.max(...meter.bound)).toBeLessThanOrEqual(100);
    const left = await db.query
      .selectFrom("core_activity")
      .select(sql<number>`count(*)`.as("n"))
      .where("conversation_id", "in", jsonList(ids))
      .executeTakeFirst();
    expect(Number(left?.n)).toBe(0);
  });
});
