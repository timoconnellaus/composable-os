// What an idle host costs every ten minutes (docs/cloudflare-costs.md): cos-app's `*/10 * * * *`
// cron (the embedding catch-up, the adjudicator's sweep, the blob deletion drain and the agents'
// sweep) on a host with nothing to do. It writes no row and reads a handful.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { runAdjudicatorCron } from "../src/server/adjudicator.ts";
import { runEmbeddingCron } from "../src/server/ai.ts";
import { runAgentJobCron } from "../src/server/assistant/job-cron.ts";
import { runBlobDeletionCron } from "../src/server/purge.ts";
import { meterDatabase } from "./database.ts";

describe("an idle ten minutes", () => {
  it("the four steps write no row and read a few", async () => {
    const meter = meterDatabase();
    const idle = { ...env, DB: meter.db } as unknown as typeof env;
    // Twice: the first run on a new host may record where a backfill stands.
    for (let round = 0; round < 2; round++) {
      meter.reset();
      await runEmbeddingCron(idle);
      await runAdjudicatorCron(idle);
      await runBlobDeletionCron(idle);
      await runAgentJobCron(idle);
    }
    // 7 statements today, on either database.
    expect(meter.statements).toBeGreaterThan(0);
    expect(meter.statements).toBeLessThanOrEqual(10);
    // Rows are D1's to count (stage 67: a cost test holds a path to its statements; the rows
    // budgets go at the switch). An UPDATE that matches no queued agent is a statement but writes
    // no row.
    if (meter.rowsWritten !== null) expect(meter.rowsWritten).toBe(0);
    if (meter.rowsRead !== null) expect(meter.rowsRead).toBeLessThanOrEqual(20);
  });
});
