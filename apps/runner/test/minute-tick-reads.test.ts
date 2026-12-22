// The minute cron runs on every client every minute, idle or not, so what it reads is paid for
// all day: the live fleet's database used up its monthly network allowance in four days when two
// of its steps read the packs' whole manifests (hundreds of kilobytes) each tick. It reads only
// the parts of a manifest it needs, by path (`manifest -> 'routineMail'`), never the column whole.
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { minuteTick } from "../src/runner.ts";
import { meterStatements } from "./statement-meter.ts";

describe("the minute cron's reads", () => {
  it("never reads a pack's whole manifest", async () => {
    const meter = meterStatements();
    await minuteTick({ ...env, DB: meter.db }, new Date());
    const sqls = meter.statements.map((s) => s.sql);
    // The routine messages' kinds are read each tick (the notifications step), by path.
    expect(sqls.some((sql) => sql.includes("'routineMail'"))).toBe(true);
    expect(sqls.filter((sql) => /"manifest"/.test(sql))).toEqual([]);
  });
});
