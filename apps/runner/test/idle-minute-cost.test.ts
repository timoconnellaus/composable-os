// What an idle host costs a minute (docs/cloudflare-costs.md): cos-runner's `* * * * *` tick on a
// host with the shipped packs and nothing to do. It writes nothing (no audit row, no heartbeat,
// no state saved unchanged): a step that has work reads whether it has, outside the pipeline,
// before it calls its operation (ADR 0130, amended 2026-11-24). With 500 checklist day runs on
// file a quiet minute still sends a bounded number of statements. (The rows-read budgets and
// query plan checks went with SQLite, stage 67 step 14: Postgres reports neither per statement.)

import { installShippedExtensions } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { runOrdersTick } from "../src/integrations/payments.ts";
import { minuteTick } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { db, host } from "./helpers.ts";
import { meterStatements } from "./statement-meter.ts";

/** The schema registry's stamp (refreshSchemaRegistry): counts over the extension schema tables. */
const STAMP = /FROM core_extension_fields\)/;

const meter = meterStatements();
/** The statements other than reads: a quiet minute sends none. */
const writes = () =>
  meter.statements.filter((s) => !/^\s*(SELECT|WITH)/i.test(s.sql)).map((s) => s.sql.slice(0, 80));
const metered = { ...env, DB: meter.db } as typeof env;

/** Day checklist runs still open and closing a week on: on file, not due. */
async function seedChecklistRuns(n: number, closes: number): Promise<void> {
  const insert = (...params: unknown[]) =>
    rawSql.statement(
      `INSERT INTO core_checklist_run (id, object_type, record_id, checklist_id, version, name, steps,
       opens, closes, state, made_at, doers_kind)
     VALUES (?, 'checklist.day', ?, 'chk_idle_cost', 1, 'Opening', '[{"text":"Lights","required":true}]',
       ?, ?, 'open', '2026-11-24T00:00:00.000Z', 'staff')`,
      ...params,
    );
  for (let at = 0; at < n; at += 100) {
    await rawSql.batch(
      Array.from({ length: Math.min(100, n - at) }, (_, i) =>
        insert(`ckr_idle_cost_${at + i}`, `day_idle_cost_${at + i}`, closes - 3600, closes),
      ),
    );
  }
}

describe("an idle minute", () => {
  // From five past the hour: the hourly date-relative scan (ADR 0460) has marked its hour by then.
  const start = Date.parse("2026-11-24T10:05:00.000Z");
  beforeAll(async () => {
    await installShippedExtensions({ db, host });
    await seedChecklistRuns(500, Math.floor(start / 1000) + 7 * 86_400);
    // The first ticks of a new host do one-off work (the duplicate scan's backfill and its first
    // nightly pass): past them, a minute with nothing to do is what every later minute costs.
    for (let i = 0; i < 4; i++) await minuteTick(metered, new Date(start + i * 60_000));
  });

  it("writes nothing and sends a bounded number of statements", async () => {
    meter.reset();
    const result = await minuteTick(metered, new Date(start + 10 * 60_000));
    expect(result.paused).toBe(false);

    expect(writes()).toEqual([]);

    // 41 statements on 2026-11-24, from about 20 steps of one to three indexed reads each. The
    // bound leaves room for a new step's few reads; the stamp (a read of every extension field)
    // runs at most twice. 62 on 2026-12-22 (stage 103): one indexed read each for the follow-ups
    // due and the campaigns still going, and on each fifth minute (this one) one read for sends
    // a stopped host left half done. 60 on 2026-12-25 (stage 148): one read says whether any text
    // or push is due, in place of each step's own.
    expect(meter.statements.length).toBeLessThanOrEqual(64);
    const stamps = meter.statements.filter((s) => STAMP.test(s.sql));
    expect(stamps.length).toBeLessThanOrEqual(2);
  });

  it("an hour's first minute writes nothing", async () => {
    meter.reset();
    await minuteTick(metered, new Date(Date.parse("2026-11-24T12:00:00.000Z")));
    expect(writes()).toEqual([]);
  });

  it("a day of idle minutes is under 90,000 statements and writes no row", async () => {
    meter.reset();
    for (let i = 0; i < 5; i++) await minuteTick(metered, new Date(start + (15 + i) * 60_000));
    expect(writes()).toEqual([]);
    expect((meter.statements.length / 5) * 1440).toBeLessThan(90_000);
  });

  it("a step with work still runs it: an order past its time is expired, and audited", async () => {
    const at = new Date(start + 30 * 60_000);
    const past = new Date(at.getTime() - 60_000).toISOString();
    await rawSql.run(
      "INSERT INTO core_order (id, email, currency, total, state, expires_at, placed_as, created_at, updated_at) VALUES ('ord_idle_cost_due', 'buyer@example.com', 'AUD', 100, 'pending', ?, 'public', ?, ?)",
      past,
      past,
      past,
    );
    const result = await runOrdersTick(env, at);
    expect(result.expired).toBe(1);
    const order = await rawSql.first<{ state: string }>(
      "SELECT state FROM core_order WHERE id = 'ord_idle_cost_due'",
    );
    expect(order?.state).toBe("expired");
    const audit = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_audit WHERE operation = 'order.expireDue' AND at = ?",
      at.toISOString(),
    );
    expect(audit?.n).toBe(1);
  });

  it("the subscription sweep's unindexed reads run in an hour's first minute only", async () => {
    const minute = await runOrdersTick(env, new Date(start + 40 * 60_000));
    expect(minute.subscriptions).toEqual({ pastDueLapsed: 0, eventsMissing: 0, offerPlansGone: 0 });
    meter.reset();
    await runOrdersTick(metered, new Date(start + 41 * 60_000));
    expect(meter.statements.some((s) => /current_period_end/.test(s.sql))).toBe(false);
    meter.reset();
    await runOrdersTick(metered, new Date(Date.parse("2026-11-24T13:00:00.000Z")));
    expect(meter.statements.some((s) => /current_period_end/.test(s.sql))).toBe(true);
  });
});
