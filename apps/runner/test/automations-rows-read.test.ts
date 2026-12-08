// The automation runtime's queries keep to their indexes (ADR 0130, cost audit U3): rows read
// budgets and EXPLAIN QUERY PLAN for trigger matching, run history (by automation and by record),
// the rate counters, the date-relative scan and the retention purge. Pattern: packages/core
// test/retention.test.ts.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  invokeByName,
  loadEnabledAutomations,
  purgeAutomationRuns,
  recordsOnDate,
} from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { beforeAll, describe, expect, it } from "vitest";
import { FIXTURE_FILES, FIXTURE_ID, ITEM } from "./automation-fixture.ts";
import { dialect, type RawStatement, rawSql } from "./database.ts";
import { call, context, createAdmin, install } from "./helpers.ts";
import { meterStatements } from "./statement-meter.ts";

// On Postgres (stage 67) the meter counts statements but no rows and reads no query plans: the
// budgets below hold on the D1 run, and the reads' results on both.
const meter = meterStatements(env.DB);
const metered = meter.db;
const meteredDb = createCrmDb(metered);

async function measure<T>(fn: () => Promise<T>): Promise<{ result: T; rows: number | null }> {
  meter.reset();
  const result = await fn();
  return { result, rows: meter.rowsRead };
}

/** Full scans of `tables` in the recorded statements' plans (searches through an index are fine). */
async function scans(tables: readonly string[]): Promise<string[]> {
  const found: string[] = [];
  if (dialect === "postgres") return found;
  for (const { sql, params } of meter.statements) {
    if (!/^\s*(SELECT|DELETE|UPDATE|WITH)/i.test(sql)) continue;
    const plan = await rawSql.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, ...params);
    for (const { detail } of plan) {
      for (const table of tables) {
        if (new RegExp(`^SCAN ${table}\\b`).test(detail) && !/USING .*INDEX/.test(detail)) {
          found.push(`${detail} ← ${sql.slice(0, 120)}`);
        }
      }
    }
  }
  return found;
}

let admin: ActingUser;
const AUTOMATION = `${FIXTURE_ID}.onCreate`;

beforeAll(async () => {
  admin = await createAdmin();
  await install(admin, FIXTURE_ID, FIXTURE_FILES);
  // Run history for many automations, so an unindexed read would show.
  const now = Date.now();
  const statements: RawStatement[] = [];
  for (let i = 0; i < 600; i++) {
    const at = new Date(now - i * 60_000).toISOString();
    const automation = i % 6 === 0 ? AUTOMATION : `other.a${i % 5}`;
    statements.push(
      rawSql.statement(
        "INSERT INTO core_automation_runs (id, automation_id, extension_id, workflow_id, trigger, record_object, record_id, status, root_event_id, started_at, updated_at) VALUES (?, ?, 'x', ?, '{}', 'autot.item', ?, ?, ?, ?, ?)",
        `arn_${String(i).padStart(26, "0")}`,
        automation,
        `run-${i}`,
        `rec_${i % 50}`,
        i % 3 ? "completed" : "failed",
        `aud_${i % 10}`,
        at,
        at,
      ),
      rawSql.statement(
        "INSERT INTO core_automation_run_records (object_type, record_id, run_id, role, at) VALUES ('autot.item', ?, ?, 'trigger', ?)",
        `rec_${i % 50}`,
        `arn_${String(i).padStart(26, "0")}`,
        at,
      ),
    );
  }
  for (let i = 0; i < statements.length; i += 100) {
    await rawSql.batch(statements.slice(i, i + 100));
  }
  for (let i = 0; i < 60; i++) {
    await call(admin, "record.create", {
      object: ITEM,
      values: { name: `D${i}`, level: 1, due: `2027-0${1 + (i % 6)}-1${i % 10}` },
    });
  }
});

describe("rows read and query plans", () => {
  it("trigger matching reads the enabled automations of the event's objects only", async () => {
    const { result, rows } = await measure(() =>
      loadEnabledAutomations(meteredDb.query, ["record", "fieldChanged"], [ITEM]),
    );
    expect(result.map((a) => a.id).sort()).toEqual([
      `${FIXTURE_ID}.onCreate`,
      `${FIXTURE_ID}.onLevel`,
    ]);
    if (rows !== null) expect(rows).toBeLessThanOrEqual(20);
    expect(await scans(["core_automations"])).toEqual([]);
  });

  it("an automation's runs page", async () => {
    const { result, rows } = await measure(() =>
      invokeByName(
        "automation.runs",
        { id: AUTOMATION, limit: 20 },
        {
          ...context(admin),
          db: meteredDb,
        },
      ),
    );
    expect((result as { items: unknown[] }).items).toHaveLength(20);
    if (rows !== null) expect(rows).toBeLessThanOrEqual(120);
    expect(await scans(["core_automation_runs"])).toEqual([]);
  });

  it("a record's runs (the per-record Automations section)", async () => {
    const { result, rows } = await measure(() =>
      invokeByName(
        "automation.runs",
        { record: { object: ITEM, id: "rec_7" }, limit: 50 },
        { ...context(admin), db: meteredDb },
      ),
    );
    expect((result as { items: unknown[] }).items).toHaveLength(12);
    if (rows !== null) expect(rows).toBeLessThanOrEqual(150);
    expect(await scans(["core_automation_runs", "core_automation_run_records"])).toEqual([]);
  });

  it("the rate counters and the fan-out count read by key", async () => {
    const { rows } = await measure(async () => {
      await meteredDb.query
        .selectFrom("core_automation_counters")
        .select("writes")
        .where("automation_id", "=", AUTOMATION)
        .where("hour", "=", new Date().toISOString().slice(0, 13))
        .executeTakeFirst();
      await meteredDb.query
        .selectFrom("core_automation_runs")
        .select((eb) => eb.fn.countAll().as("n"))
        .where("root_event_id", "=", "aud_3")
        .executeTakeFirst();
    });
    if (rows !== null) expect(rows).toBeLessThanOrEqual(70);
    expect(await scans(["core_automation_counters", "core_automation_runs"])).toEqual([]);
  });

  it("the daily date-relative scan uses the date field's index", async () => {
    const { result, rows } = await measure(() =>
      recordsOnDate(meteredDb.query, ITEM, "due", "2027-01-10", 500),
    );
    expect(result.length).toBeGreaterThan(0);
    if (rows !== null) expect(rows).toBeLessThanOrEqual(result.length * 2 + 10);
    expect(await scans(["x_autot_item"])).toEqual([]);
  });

  it("the retention purge takes the oldest runs of a status through its index", async () => {
    const future = new Date(Date.now() + 40 * 86_400_000).toISOString();
    const { result, rows } = await measure(() =>
      purgeAutomationRuns(meteredDb.query, future, { chunk: 100, maxChunks: 2 }),
    );
    expect(result.deleted).toBeGreaterThan(0);
    if (rows !== null) expect(rows).toBeLessThanOrEqual(2_500);
    expect(await scans(["core_automation_runs", "core_automation_run_records"])).toEqual([]);
  });
});
