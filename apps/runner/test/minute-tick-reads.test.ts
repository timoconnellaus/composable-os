// The minute cron runs on every client every minute, idle or not, so what it reads is paid for
// all day: the live fleet's database used up its monthly network allowance in four days when two
// of its steps read the packs' whole manifests (hundreds of kilobytes) each tick. It reads only
// the parts of a manifest it needs, by path (`manifest -> 'routineMail'`), never the column whole.
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { minuteTick } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { meterStatements } from "./statement-meter.ts";

describe("the minute cron's reads", () => {
  it("never reads a pack's whole manifest", async () => {
    // A text whose quiet hours are over: with a message to release, the step reads the packs' kinds.
    const past = new Date(Date.now() - 60_000).toISOString();
    await rawSql.run(
      `INSERT INTO core_routine_mail (id, kind, message, extension_id, record_object, record_id, channel,
         recipient, recipient_key, recipient_rule, trigger_type, idempotency_key, routine, status,
         wait_until, created_at, updated_at)
       VALUES ('rml_tick_reads', 'gone.kind', 'm', 'gone', 'gone.record', 'rec_1', 'text', '+61400000001',
         'text:k', 'person', 'record', 'tick-reads', TRUE, 'waiting', ?, ?, ?)`,
      past,
      past,
      past,
    );
    const meter = meterStatements();
    await minuteTick({ ...env, DB: meter.db }, new Date());
    const sqls = meter.statements.map((s) => s.sql);
    // Read by path. The kind is no longer declared, so its message is off, not sent.
    expect(sqls.some((sql) => sql.includes("'routineMail'"))).toBe(true);
    expect(sqls.filter((sql) => /"manifest"/.test(sql))).toEqual([]);
    const row = await rawSql.first<{ status: string }>(
      "SELECT status FROM core_routine_mail WHERE id = 'rml_tick_reads'",
    );
    expect(row?.status).toBe("off");
  });
});
