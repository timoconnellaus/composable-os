// Migration 2350 (ADR 2150) over a filled database: a client's schema as it stood, with orders paid
// by card and by hand, refunded, part paid and with payment pages open, then the migration on its
// own. Nothing already there changes, what was refused stays refused, and what the ledger's rules
// allow and refuse is tried against rows written before and after it. It cannot be rolled back.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { freshSchema, testPool } from "../testing/postgres.ts";
import { baselineStatements, migrationFiles } from "../testing/postgres-baseline.ts";

const NAME = "2350_stored_value.sql";
const AT = "2026-12-01T00:00:00.000Z";
const ORDERS = 2000;

const pool = testPool(4);
let db: CrmDb;
let drop: () => Promise<void>;

const run = (statements: readonly string[]) =>
  db.batch(statements.map((statement) => CompiledQuery.raw(statement)));
const rows = async (query: string): Promise<Record<string, unknown>[]> =>
  (await db.query.executeQuery<Record<string, unknown>>(CompiledQuery.raw(query))).rows;

const TABLES = ["core_order", "core_order_payment", "core_order_refund", "core_order_checkout"];
/** Every row of the order tables as text, less the column this migration adds. */
const everything = async () =>
  Promise.all(
    TABLES.map(async (table) => {
      const [row] = await rows(
        `SELECT count(*)::int AS n, md5(string_agg((to_jsonb(t) - 'credit')::text, ',' ORDER BY (to_jsonb(t) - 'credit')::text)) AS sum FROM ${table} t`,
      );
      return { table, ...row };
    }),
  );

const order = (id: string, total: number, paid = 0, state = "pending") =>
  `INSERT INTO core_order (id, email, currency, total, paid, state, pay, placed_as, created_at, updated_at)
   VALUES ('${id}', 'a@example.com', 'AUD', ${total}, ${paid}, '${state}', 'full', 'staff', '${AT}', '${AT}')`;
const entry = (
  id: string,
  of: string,
  kind: string,
  amount: number,
  more: { lot?: string; order?: string; payment?: string; refund?: string; rule?: string } = {},
) => {
  const text = (value: string | undefined) => (value ? `'${value}'` : "NULL");
  return `INSERT INTO core_stored_value_entry (id, stored_value_id, lot_id, kind, amount, rule, order_id, payment_id, refund_id, created_at)
   VALUES ('${id}', '${of}', '${more.lot ?? id}', '${kind}', ${amount}, '${more.rule ?? "order"}', ${text(more.order)}, ${text(more.payment)}, ${text(more.refund)}, '${AT}')`;
};
const credit = (id: string, person: string) =>
  `INSERT INTO core_stored_value (id, kind, person_id, currency, created_at, updated_at)
   VALUES ('${id}', 'credit', '${person}', 'AUD', '${AT}', '${AT}')`;
const payment = (id: string, orderId: string, amount: number, of: string | null) =>
  `INSERT INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, payment_ref, received_at, method, stored_value_id)
   VALUES ('host', '${id}', '${orderId}', ${amount}, 'AUD', 'applied', '${id}', '${AT}', 'stored_value', ${of ? `'${of}'` : "NULL"})`;
const balance = async (id: string) =>
  (await rows(`SELECT balance FROM core_stored_value WHERE id = '${id}'`))[0]?.balance;

let before: Awaited<ReturnType<typeof everything>>;

beforeAll(async () => {
  const fresh = await freshSchema(pool, "credit");
  drop = fresh.drop;
  db = createPostgresCrmDb({ connection: pool, schema: fresh.schema });
  await run(baselineStatements());
  for (const migration of migrationFiles().filter((file) => file.name < NAME)) {
    await run(migration.queries);
  }
  await run([
    `INSERT INTO core_person (id, display_name, created_at, updated_at)
     VALUES ('p1', 'Sam', '${AT}', '${AT}'), ('p2', 'Alex', '${AT}', '${AT}')`,
    // Every way an order stood: unpaid, paid by card, paid by hand, part paid and refunded.
    `INSERT INTO core_order (id, person_id, email, currency, total, paid, refunded, state, pay, deposit, balance_due_at, placed_as, created_at, updated_at)
     SELECT 'o' || n, CASE WHEN n % 3 = 0 THEN 'p1' END, 'buyer' || n || '@example.com', 'AUD', 5000,
       CASE n % 5 WHEN 0 THEN 0 WHEN 3 THEN 1000 ELSE 5000 END, CASE n % 5 WHEN 4 THEN 5000 ELSE 0 END,
       (ARRAY['pending', 'paid', 'paid', 'part_paid', 'refunded'])[n % 5 + 1],
       CASE WHEN n % 5 = 3 THEN 'deposit' ELSE 'full' END, CASE WHEN n % 5 = 3 THEN 1000 END, CASE WHEN n % 5 = 3 THEN timestamptz '${AT}' END,
       'customer', '${AT}', '${AT}'
     FROM generate_series(1, ${ORDERS}) n`,
    `INSERT INTO core_order_checkout (provider, ref, order_id, amount, currency, kind, created_at)
     SELECT 'fake', 'cs' || n, 'o' || n, CASE WHEN n % 5 = 3 THEN 1000 ELSE 5000 END, 'AUD',
       CASE WHEN n % 5 = 3 THEN 'deposit' ELSE 'full' END, '${AT}'
     FROM generate_series(1, ${ORDERS}) n WHERE n % 5 <> 2`,
    `INSERT INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, payment_ref, received_at)
     SELECT 'fake', 'ev' || n, 'o' || n, CASE WHEN n % 5 = 3 THEN 1000 ELSE 5000 END, 'AUD', 'applied', 'pi' || n, '${AT}'
     FROM generate_series(1, ${ORDERS}) n WHERE n % 5 IN (1, 3, 4)`,
    `INSERT INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, payment_ref, received_at, method, recorded_kind, recorded_by, received_on)
     SELECT 'host', 'opy' || n, 'o' || n, 5000, 'AUD', 'applied', 'opy' || n, '${AT}', 'recorded', 'cash', 'u1', '2026-12-01'
     FROM generate_series(1, ${ORDERS}) n WHERE n % 5 = 2`,
    `INSERT INTO core_order_refund (id, order_id, provider, payment_ref, amount, currency, status, confirmed_at, created_at)
     SELECT 'rf' || n, 'o' || n, 'fake', 'pi' || n, 5000, 'AUD', 'confirmed', '${AT}', '${AT}'
     FROM generate_series(1, ${ORDERS}) n WHERE n % 5 = 4`,
  ]);
  before = await everything();
  const migration = migrationFiles().find((file) => file.name === NAME);
  await run(migration?.queries ?? []);
});

afterAll(async () => {
  await drop?.();
});

describe("credit's migration over a business's orders", () => {
  it("changes nothing already there", async () => {
    expect(await everything()).toEqual(before);
    expect(before.every((table) => Number((table as { n?: number }).n) > 0)).toBe(true);
    expect(await rows("SELECT DISTINCT credit FROM core_order_checkout")).toEqual([{ credit: 0 }]);
  });

  it("lets rows from before go on changing as they did", async () => {
    // An open page's order is paid, a paid one refunded by hand, a person's order erased.
    await run([
      `INSERT INTO core_order_payment (provider, event_id, order_id, amount, currency, outcome, payment_ref, received_at)
       VALUES ('fake', 'late1', 'o5', 5000, 'AUD', 'applied', 'pi_late1', '${AT}')`,
      `INSERT INTO core_order_refund (id, order_id, provider, payment_ref, amount, currency, status, confirmed_at, created_at, method, recorded_kind, requested_by)
       VALUES ('rfh', 'o2', 'host', 'opy2', 5000, 'AUD', 'confirmed', '${AT}', '${AT}', 'recorded', 'cash', 'u1')`,
      `INSERT INTO core_order_checkout (provider, ref, order_id, amount, currency, kind, created_at)
       VALUES ('fake', 'again', 'o10', 5000, 'AUD', 'full', '${AT}')`,
    ]);
    await expect(
      run([
        `INSERT INTO core_order_checkout (provider, ref, order_id, amount, currency, kind, created_at)
         VALUES ('fake', 'less', 'o10', 4000, 'AUD', 'full', '${AT}')`,
      ]),
    ).rejects.toThrow("core_order_checkout_stale");
  });

  it("still refuses a voucher, and a payment by credit with no entry for it", async () => {
    await expect(run([payment("x1", "o15", 5000, null)])).rejects.toThrow(
      "core_order_payment_ledger",
    );
    await expect(
      run([payment("x2", "o15", 5000, null).replace("'stored_value'", "'voucher'")]),
    ).rejects.toThrow("core_order_payment_ledger");
    await expect(
      run([
        `INSERT INTO core_order_refund (id, order_id, provider, payment_ref, amount, currency, status, confirmed_at, created_at, method)
         VALUES ('x3', 'o1', 'host', 'pi1', 5000, 'AUD', 'confirmed', '${AT}', '${AT}', 'stored_value')`,
      ]),
    ).rejects.toThrow("core_order_payment_ledger");
  });
});

describe("the ledger", () => {
  it("is what the entries add up to, held, given back, spent and refunded", async () => {
    await run([
      credit("c1", "p1"),
      entry("e1", "c1", "issue", 2000, { rule: "staff" }),
      order("q1", 5000),
      entry("e2", "c1", "hold", -2000, { lot: "e1", order: "q1" }),
    ]);
    expect(await balance("c1")).toBe(0);
    // The page asks for the rest, and only while the credit is held.
    await run([
      `INSERT INTO core_order_checkout (provider, ref, order_id, amount, currency, kind, created_at, credit)
       VALUES ('fake', 'q1a', 'q1', 3000, 'AUD', 'full', '${AT}', 2000)`,
    ]);
    await expect(
      run([
        `INSERT INTO core_order_checkout (provider, ref, order_id, amount, currency, kind, created_at, credit)
         VALUES ('fake', 'q1b', 'q1', 2500, 'AUD', 'full', '${AT}', 2500)`,
      ]),
    ).rejects.toThrow("core_order_checkout_stale");
    await run([
      entry("e3", "c1", "release", 2000, { lot: "e1", order: "q1" }),
      entry("e4", "c1", "spend", -2000, { lot: "e1", order: "q1", payment: "opyq" }),
      payment("opyq", "q1", 2000, "c1"),
    ]);
    // More than was spent cannot come back.
    await expect(
      run([entry("e5", "c1", "refund", 2500, { order: "q1", payment: "opyq", refund: "rq" })]),
    ).rejects.toThrow("core_stored_value_ledger");
    await run([
      entry("e6", "c1", "refund", 1500, { order: "q1", payment: "opyq", refund: "rq" }),
      `INSERT INTO core_order_refund (id, order_id, provider, payment_ref, amount, currency, status, confirmed_at, created_at, method)
       VALUES ('rq', 'q1', 'host', 'opyq', 1500, 'AUD', 'confirmed', '${AT}', '${AT}', 'stored_value')`,
    ]);
    expect(await balance("c1")).toBe(1500);
  });

  it("refuses the second of two that spend the last of it at once", async () => {
    await run([
      credit("c2", "p2"),
      entry("f1", "c2", "issue", 2000, { rule: "staff" }),
      order("q2", 2000),
      order("q3", 2000),
    ]);
    const spend = (id: string, orderId: string) =>
      run([
        entry(`s${id}`, "c2", "spend", -2000, { lot: "f1", order: orderId, payment: `op${id}` }),
        payment(`op${id}`, orderId, 2000, "c2"),
      ]);
    const both = await Promise.allSettled([spend("a", "q2"), spend("b", "q3")]);
    expect(both.map((one) => one.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(
      String((both.find((o) => o.status === "rejected") as PromiseRejectedResult).reason),
    ).toContain("core_stored_value_short");
    expect(await balance("c2")).toBe(0);
  });

  it("cannot be edited, deleted or set by hand", async () => {
    await expect(
      run(["UPDATE core_stored_value SET balance = 9000 WHERE id = 'c2'"]),
    ).rejects.toThrow("core_stored_value_ledger");
    await expect(
      run(["UPDATE core_stored_value_entry SET amount = 9000 WHERE id = 'f1'"]),
    ).rejects.toThrow("core_stored_value_fixed");
    await expect(run(["DELETE FROM core_stored_value_entry WHERE id = 'f1'"])).rejects.toThrow(
      "core_stored_value_kept",
    );
    await expect(run([credit("c3", "p2")])).rejects.toThrow();
  });

  it("keeps the ledger without the name when a person is deleted", async () => {
    await run([
      "UPDATE core_order SET person_id = NULL WHERE person_id = 'p1'",
      "DELETE FROM core_person WHERE id = 'p1'",
    ]);
    expect(await rows("SELECT person_id, balance FROM core_stored_value WHERE id = 'c1'")).toEqual([
      { person_id: null, balance: 1500 },
    ]);
  });
});
