// What the Postgres handle gives the code (stage 67, "What the handle gives the code"): booleans as
// booleans, instants, dates and times as the strings the code and the wire carry (never a Date),
// jsonb parsed, bigint and numeric as numbers that refuse to lose digits.
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb, parseTime, parseTimestamptz, toParameter } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";

interface Tables {
  v: {
    id: string;
    flag: boolean | null;
    at: string | null;
    day: string | null;
    clock: string | null;
    doc: unknown;
    big: number | null;
    amount: number | null;
  };
}

const pool = testPool(2);
let db: CrmDb;
let q: Kysely<Tables>;
let drop: () => Promise<void>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "values");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  q = db.query as unknown as Kysely<Tables>;
  await db.batch([
    sql`CREATE TABLE v (id text PRIMARY KEY, flag boolean, at timestamptz, day date, clock time,
      doc jsonb, big bigint, amount numeric)`.compile(db.query),
  ]);
});

afterAll(async () => {
  await drop();
});

async function row(id: string) {
  return q.selectFrom("v").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
}

describe("booleans", () => {
  it("go in and come out as true and false", async () => {
    await q
      .insertInto("v")
      .values([
        { id: "b1", flag: true },
        { id: "b0", flag: false },
      ])
      .execute();
    expect((await row("b1")).flag).toBe(true);
    expect((await row("b0")).flag).toBe(false);
    const { rows } = await sql<{ n: number }>`SELECT count(*) AS n FROM v WHERE flag`.execute(q);
    expect(rows[0]?.n).toBe(1);
  });
});

describe("instants, dates and times", () => {
  it("give a timestamptz back as the ISO-8601 UTC string with milliseconds", async () => {
    await q.insertInto("v").values({ id: "t1", at: "2026-12-08T10:00:00.123+11:00" }).execute();
    expect((await row("t1")).at).toBe("2026-12-07T23:00:00.123Z");
    await q.insertInto("v").values({ id: "t2", at: "2026-12-08T00:00:00.000Z" }).execute();
    expect((await row("t2")).at).toBe("2026-12-08T00:00:00.000Z");
  });

  it("take a Date as its instant, whatever the machine's zone", async () => {
    const at = new Date("2026-06-30T23:59:59.999Z");
    // A Date bound through the handle (pg alone would write the machine's local time).
    await sql`INSERT INTO v (id, at) VALUES ('t3', ${at})`.execute(q);
    expect((await row("t3")).at).toBe("2026-06-30T23:59:59.999Z");
    expect(toParameter(at)).toBe("2026-06-30T23:59:59.999Z");
  });

  it("cut microseconds to milliseconds and read any offset", () => {
    expect(parseTimestamptz("2026-12-08 00:00:00.123456+00")).toBe("2026-12-08T00:00:00.123Z");
    expect(parseTimestamptz("2026-12-08 10:30:00+10:30")).toBe("2026-12-08T00:00:00.000Z");
    expect(parseTimestamptz("2026-12-07 19:00:00-05")).toBe("2026-12-08T00:00:00.000Z");
    expect(() => parseTimestamptz("infinity")).toThrow(RangeError);
  });

  it("give a date back as YYYY-MM-DD, unshifted by any zone", async () => {
    await q.insertInto("v").values({ id: "d1", day: "2026-01-01" }).execute();
    expect((await row("d1")).day).toBe("2026-01-01");
    const { rows } = await sql<{ d: unknown }>`SELECT '2026-12-31'::date AS d`.execute(q);
    expect(rows[0]?.d).toBe("2026-12-31");
  });

  it("give a time back as HH:MM", async () => {
    await q.insertInto("v").values({ id: "c1", clock: "09:30" }).execute();
    expect((await row("c1")).clock).toBe("09:30");
    expect(parseTime("09:30:15")).toBe("09:30:15");
  });

  it("set the session zone to UTC in every unit, so casts of an instant to a date agree", async () => {
    const { rows } = await sql<{ d: string }>`
      SELECT ('2026-12-08T23:30:00Z'::timestamptz)::date AS d`.execute(q);
    expect(rows[0]?.d).toBe("2026-12-08");
  });

  it("never give back a Date, also in arrays", async () => {
    const { rows } = await sql<{ ats: unknown[]; days: unknown[] }>`
      SELECT ARRAY['2026-12-08T00:00:00Z'::timestamptz] AS ats, ARRAY['2026-12-08'::date] AS days`.execute(
      q,
    );
    expect(rows[0]).toEqual({ ats: ["2026-12-08T00:00:00.000Z"], days: ["2026-12-08"] });
  });
});

describe("jsonb", () => {
  it("comes back parsed, and an object is sent as a value", async () => {
    await q
      .insertInto("v")
      .values({ id: "j1", doc: { a: 1, list: ["x", true, null] } })
      .execute();
    expect((await row("j1")).doc).toEqual({ a: 1, list: ["x", true, null] });
  });

  it("takes an array as JSON when it is sent as JSON text", async () => {
    await sql`INSERT INTO v (id, doc) VALUES ('j2', ${JSON.stringify([1, 2])}::jsonb)`.execute(q);
    expect((await row("j2")).doc).toEqual([1, 2]);
    const { rows } = await sql<{ n: number }>`SELECT doc->>0 AS n FROM v WHERE id = 'j2'`.execute(
      q,
    );
    expect(rows[0]?.n).toBe("1");
  });
});

describe("bigint and numeric", () => {
  it("come back as numbers", async () => {
    await q
      .insertInto("v")
      .values({ id: "n1", big: 9_007_199_254_740_991, amount: 12.5 })
      .execute();
    const got = await row("n1");
    expect(got.big).toBe(9_007_199_254_740_991);
    expect(got.amount).toBe(12.5);
    const { rows } = await sql<{ n: unknown; s: unknown }>`
      SELECT count(*) AS n, sum(big) AS s FROM v WHERE id = 'n1'`.execute(q);
    expect(rows[0]).toEqual({ n: 1, s: 9_007_199_254_740_991 });
  });

  it("throw past 2^53 instead of losing digits", async () => {
    await sql`INSERT INTO v (id, big, amount) VALUES ('n2', 9007199254740993, 1e20)`.execute(q);
    await expect(row("n2")).rejects.toThrow(RangeError);
    await expect(sql`SELECT amount FROM v WHERE id = 'n2'`.execute(q)).rejects.toThrow(
      /past what a JavaScript number holds/,
    );
    await expect(sql`SELECT ARRAY[9007199254740993::bigint] AS a`.execute(q)).rejects.toThrow(
      RangeError,
    );
  });
});
