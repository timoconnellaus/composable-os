// Stage 52 step 1 (ADR 0790), what the biggest close costs: a month of 100,000 lines (the most
// one close writes), 1,000 entries, 100,000 report rows and 100,000 counted sources, written as
// one batch. D1 allows 1,000 statements an invocation and 100 bound parameters a statement (the
// local runtime enforces neither): the close writes 500 rows to a statement, one JSON parameter
// each. Listing the months reads a handful of statements whatever has been closed.
import { beforeAll, describe, expect, it } from "vitest";
import { CLOSE_CHUNK, closePlan, MAX_CLOSE_LINES, type PeriodBook } from "../src/finance/close.ts";
import { monthRange } from "../src/finance/day.ts";
import { type ActingUser, invokeByName, newId } from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { createUser } from "./helpers.ts";

/** The meter (test/database.ts): statements and the values each binds, the same on both runs. */
const meter = meterDatabase();
const db = meter.db;
const maxParams = () => Math.max(0, ...meter.bound);
const ZONE = "Europe/London";

describe("the cost of a close", () => {
  let admin: ActingUser;
  beforeAll(async () => {
    admin = await createUser("admin");
  });

  it("writes a month of 100,000 lines, rows and sources in one batch of a few hundred statements", async () => {
    const entries: PeriodBook["entries"] = [];
    for (let e = 0; e < 1000; e++) {
      const lines: PeriodBook["entries"][number]["lines"] = [];
      for (let i = 0; i < 50; i++) {
        lines.push(
          { heading: "money_in:provider", side: "debit", amount: 100 + i, method: "provider" },
          { heading: `sales:cat_${i}`, side: "credit", amount: 100 + i, category: `cat_${i}` },
        );
      }
      entries.push({
        key: `payout:po_${e}`,
        kind: "payout",
        date: "2023-04-15",
        belongsTo: null,
        lines,
      });
    }
    const rows: PeriodBook["rows"] = [];
    const counted: PeriodBook["counted"] = [];
    for (let i = 0; i < MAX_CLOSE_LINES; i++) {
      rows.push({
        report: "sales",
        personId: null,
        name: null,
        email: null,
        data: { order: `ord_${i}`, amount: 100 },
      });
      counted.push({ kind: "payment", id: `pay_${i}` });
    }
    const book: PeriodBook = {
      entries,
      rows,
      counted,
      guards: ["SELECT count(*) FROM core_finance_counted"],
    };
    const id = newId("financePeriod");
    const plan = await closePlan(
      { db: db.query, now: "2026-11-24T00:00:00.000Z" },
      {
        id,
        month: "2023-04",
        range: monthRange("2023-04", ZONE),
        version: 1,
        by: admin.id,
        book,
        guardValues: [0],
      },
    );
    const writes =
      3 * (MAX_CLOSE_LINES / CLOSE_CHUNK) + 1000 / CLOSE_CHUNK + book.guards.length + 2;
    expect(plan.statements).toHaveLength(writes);
    meter.reset();
    const started = Date.now();
    await db.batch(plan.statements);
    const took = Date.now() - started;
    expect(meter.statements).toBe(writes);
    expect(meter.statements).toBeLessThan(700);
    expect(maxParams()).toBeLessThanOrEqual(100);
    const stored = await rawSql.first(
      "SELECT state, entry_count, line_count, row_count FROM core_finance_period WHERE id = ?",
      id,
    );
    expect(stored).toEqual({
      state: "closed",
      entry_count: 1000,
      line_count: MAX_CLOSE_LINES,
      row_count: MAX_CLOSE_LINES,
    });
    // Locally the batch runs in seconds; a Worker's limit is minutes of wall time for D1.
    expect(took).toBeLessThan(120_000);
  }, 180_000);

  it("lists the months in a few statements, however many are closed", async () => {
    await rawSql.run(
      "INSERT INTO core_settings (key, value, updated_at) VALUES ('finance_installed_at', ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      JSON.stringify("2023-01-01T00:00:00.000Z"),
    );
    meter.reset();
    await invokeByName(
      "finance.periods",
      {},
      {
        actor: "human",
        user: admin,
        origin: { surface: "ui" },
        db,
        clock: () => new Date("2026-11-24T00:00:00.000Z"),
      },
    );
    // The pipeline's own reads and audit, the settings, the versions and the names: never a read
    // per month listed (25 here).
    expect(meter.statements).toBeLessThan(20);
  });
});
