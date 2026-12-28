// Migration 2630 (ADRs 2433 and 2434) over a business's rows written before it: an order, the
// refunds owed on it and the emails sent to its families. None of them changes, one refund is still
// owed once, and several places given up on one order are each owed their own.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";

const NAME = "2630_events_for_members.sql";
const AT = "2026-06-01T00:00:00.000Z";
const TABLES = ["core_order", "core_person", "core_sellable_refund_due", "core_family_mail"];

const pool = testPool(2);
let db: CrmDb;
let drop: () => Promise<void>;
let before: Record<string, unknown>[][];

const run = (statements: readonly string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));
const rows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await db.query.executeQuery<Record<string, unknown>>(CompiledQuery.raw(query))).rows;
const everything = () =>
  Promise.all(TABLES.map((table) => rows(`SELECT * FROM ${table} ORDER BY id`)));

const due = (id: string, entered: string, record: string, payment: string | null = null) =>
  `INSERT INTO core_sellable_refund_due
     (id, order_id, payment_ref, object_type, record_id, entered, reason, created_at, updated_at)
   VALUES ('${id}', 'o1', ${payment ? `'${payment}'` : "NULL"}, 'x.ticket', '${record}',
     '${entered}', 'r', '${AT}', '${AT}')`;
const mail = (id: string, what: string) =>
  `INSERT INTO core_family_mail (id, what, child_id, subject_id, to_address, state, send_key, created_at)
   VALUES ('${id}', '${what}', 'p1', '${id}', 'a@example.com', 'sent', '${id}', '${AT}')`;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "events");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await run(baselineStatements());
  for (const migration of migrationFiles().filter((file) => file.name < NAME)) {
    await run(migration.queries);
  }
  await run([
    `INSERT INTO core_person (id, display_name, created_at, updated_at) VALUES ('p1', 'P', '${AT}', '${AT}')`,
    `INSERT INTO core_order (id, currency, total, placed_as, created_at, updated_at)
     VALUES ('o1', 'AUD', 1500, 'staff', '${AT}', '${AT}')`,
    due("d1", "cancelled", "t1"),
    due("d2", "cancelled", "t2", "pay_1"),
    ...["sign", "signed", "added", "too_old", "turning_18", "turned_18"].map((what) =>
      mail(`m-${what}`, what),
    ),
  ]);
  before = await everything();
  await run(migrationFiles().find((file) => file.name === NAME)?.queries ?? []);
}, 60_000);

afterAll(async () => {
  await drop?.();
});

describe("events for members over a business's rows", () => {
  it("leaves every order, person, refund and email as it was", async () => {
    expect(await everything()).toEqual(before);
    expect(before.map((table) => table.length)).toEqual([1, 1, 2, 6]);
  });

  it("owes one refund once still, and each place given up its own", async () => {
    await expect(run([due("d3", "cancelled", "t3")])).rejects.toThrow();
    await run([due("d4", "pulled_out", "t4"), due("d5", "pulled_out", "t5")]);
    await expect(run([due("d6", "pulled_out", "t5")])).rejects.toThrow();
  });

  it("sends a guest their link, and nothing it does not know", async () => {
    await run([mail("m-guest", "guest")]);
    await expect(run([mail("m-other", "other")])).rejects.toThrow();
  });
});
