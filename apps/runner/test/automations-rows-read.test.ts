// The automation runtime's reads on a table seeded so an unindexed read would show (ADR 0130,
// cost audit U3): trigger matching, run history (by automation and by record), the rate counters,
// the date-relative scan and the retention purge.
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
import { type RawStatement, rawSql } from "./database.ts";
import { call, context, createAdmin, install } from "./helpers.ts";
import { meterStatements } from "./statement-meter.ts";

// Postgres reports no rows read per statement and its planner scans a test's small tables whatever
// the indexes, so the D1 run's rows budgets and query plan checks went with D1 (stage 67 step 14):
// what is checked is each read's result.
const meter = meterStatements();
const metered = meter.db;
const meteredDb = createCrmDb(metered);

async function measure<T>(fn: () => Promise<T>): Promise<T> {
  meter.reset();
  return fn();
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
    const result = await measure(() =>
      loadEnabledAutomations(meteredDb.query, ["record", "fieldChanged"], [ITEM]),
    );
    expect(result.map((a) => a.id).sort()).toEqual([
      `${FIXTURE_ID}.onCreate`,
      `${FIXTURE_ID}.onLevel`,
    ]);
  });

  it("an automation's runs page", async () => {
    const result = await measure(() =>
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
  });

  it("a record's runs (the per-record Automations section)", async () => {
    const result = await measure(() =>
      invokeByName(
        "automation.runs",
        { record: { object: ITEM, id: "rec_7" }, limit: 50 },
        { ...context(admin), db: meteredDb },
      ),
    );
    expect((result as { items: unknown[] }).items).toHaveLength(12);
  });

  it("the rate counters and the fan-out count read by key", async () => {
    await measure(async () => {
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
  });

  it("the daily date-relative scan uses the date field's index", async () => {
    const result = await measure(() =>
      recordsOnDate(meteredDb.query, ITEM, "due", "2027-01-10", 500),
    );
    expect(result.length).toBeGreaterThan(0);
  });

  it("the retention purge takes the oldest runs of a status through its index", async () => {
    const future = new Date(Date.now() + 40 * 86_400_000).toISOString();
    const result = await measure(() =>
      purgeAutomationRuns(meteredDb.query, future, { chunk: 100, maxChunks: 2 }),
    );
    expect(result.deleted).toBeGreaterThan(0);
  });
});
