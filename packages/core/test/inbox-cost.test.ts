// Stage 36 step 1 (ADR 0740, acceptance criterion 15): what the inbox's reads cost. The inbox's
// list and a conversation's read are each a fixed number of statements however many conversations
// and messages there are, and an erase of a Person with a long history of conversations stays a
// handful of statements, each binding one list (D1: 1,000 statements per invocation, 100 bound
// variables per statement; the local runtime enforces neither).
import { env } from "cloudflare:workers";
import { type CrmDb, createCrmDb, jsonList, onPostgres } from "@composable-os/db";
import { sql } from "kysely";
import { beforeAll, describe, expect, it } from "vitest";
import { newConversationStatement } from "../src/inbox/index.ts";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { createPerson } from "./fixtures.ts";
import { context, createUser, db } from "./helpers.ts";

let statements = 0;
let maxBound = 0;
let rowsRead = 0;

/**
 * env.DB, counting every statement prepared (reads, and each statement of a batch). D1's own: the
 * Postgres run has no env.DB, so it is built on first use and its cases fail there until the
 * foundation's statement meter.
 */
let meteredHandle: CrmDb | undefined;
function meteredDb(): CrmDb {
  if (onPostgres(db))
    throw new Error("D1's statement meter: until the foundation's statement meter");
  meteredHandle ??= createCrmDb(meteredD1());
  return meteredHandle;
}

const meteredD1 = () =>
  new Proxy(env.DB, {
    get(target, prop) {
      if (prop === "prepare") {
        return (query: string) => {
          statements += 1;
          const wrap = (stmt: D1PreparedStatement): D1PreparedStatement =>
            new Proxy(stmt, {
              get(s, p) {
                if (p === "bind") {
                  return (...args: unknown[]) => {
                    maxBound = Math.max(maxBound, args.length);
                    return wrap(s.bind(...args));
                  };
                }
                if (p === "all" || p === "run" || p === "first" || p === "raw") {
                  return async (...args: unknown[]) => {
                    const result = await (s[p] as (...a: unknown[]) => Promise<unknown>)(...args);
                    const meta = (result as { meta?: { rows_read?: number } } | null)?.meta;
                    rowsRead += meta?.rows_read ?? 0;
                    return result;
                  };
                }
                const value = Reflect.get(s, p);
                return typeof value === "function" ? value.bind(s) : value;
              },
            });
          return wrap(target.prepare(query));
        };
      }
      if (prop === "batch") {
        // Hand D1 its own statements: the proxies above only count.
        return (batch: D1PreparedStatement[]) => target.batch(batch);
      }
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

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
  statements = 0;
  const result = await run();
  return { statements, result };
}

describe("the inbox's cost", () => {
  it("lists the inbox in the same statements for 2 conversations as for 60", async () => {
    const few = await createPerson(member);
    const many = await createPerson(member);
    await seed(few.id, 2, 1);
    await seed(many.id, 60, 1);
    const list = (personId: string) =>
      cost(() =>
        invoke("inbox.list", { personId, limit: 100 }, { ...context(member), db: meteredDb() }),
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
      rowsRead = 0;
      const out = await invoke(
        "inbox.list",
        { view: "unassigned", limit: 10 },
        { ...context(member), db: meteredDb() },
      );
      return { rows: rowsRead, items: out.items.length };
    };
    const people = await Promise.all([1, 2, 3].map(() => createPerson(member)));
    await seed(people[0]?.id as string, 20, 1);
    const small = await page();
    for (const p of people.slice(1)) await seed(p.id, 140, 1);
    const large = await page();
    expect(small.items).toBe(10);
    expect(large.items).toBe(10);
    expect(large.rows - small.rows).toBeLessThan(40);
  });

  it("reads a conversation in the same statements for 1 message as for 400", async () => {
    const person = await createPerson(member);
    const [short, long] = await seed(person.id, 2, 1).then(async ([a]) => [
      a as string,
      ...(await seed(person.id, 1, 400)),
    ]);
    const get = (id: string) =>
      cost(() => invoke("conversation.get", { id }, { ...context(member), db: meteredDb() }));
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
      invoke("person.erase", { id: one.id }, { ...context(admin), db: meteredDb() }),
    );
    const person = await createPerson(member);
    const ids = await seed(person.id, 12, 100);
    maxBound = 0;
    const erase = await cost(() =>
      invoke("person.erase", { id: person.id }, { ...context(admin), db: meteredDb() }),
    );
    expect(small.statements).toBeGreaterThan(0);
    expect(erase.statements - small.statements).toBeLessThan(1_200 / 10);
    expect(maxBound).toBeLessThanOrEqual(100);
    const left = await db.query
      .selectFrom("core_activity")
      .select(sql<number>`count(*)`.as("n"))
      .where("conversation_id", "in", jsonList(ids))
      .executeTakeFirst();
    expect(Number(left?.n)).toBe(0);
  });
});
