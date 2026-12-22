// The scheduled Trash purge entry (src/server/purge.ts), run in workerd against real Postgres.

import { GateDeniedError } from "@composable-os/core";
import { jsonColumn } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import { runScheduledMaintenance, runScheduledPurge } from "../src/server/purge.ts";
import { rawSql } from "./database.ts";

const DAY = 86_400_000;

async function trashedPerson(id: string, deletedDaysAgo: number) {
  const at = new Date(Date.now() - deletedDaysAgo * DAY).toISOString();
  await rawSql.run(
    "INSERT INTO core_person (id, display_name, created_at, updated_at, deleted_at) VALUES (?, 'Trashed', ?, ?, ?)",
    id,
    at,
    at,
    at,
  );
}

const exists = async (id: string) =>
  (await rawSql.first("SELECT 1 FROM core_person WHERE id = ?", id)) !== null;

describe("runScheduledPurge", () => {
  it("purges expired Trash through the pipeline as an audited automation", async () => {
    await trashedPerson("per_01JC00000000000000000PURGE1", 31);
    await trashedPerson("per_01JC00000000000000000KEEP01", 5);
    const result = await runScheduledPurge(env);
    expect(result).toMatchObject({ purged: 1, more: false });
    expect(await exists("per_01JC00000000000000000PURGE1")).toBe(false);
    expect(await exists("per_01JC00000000000000000KEEP01")).toBe(true);

    const audit = await rawSql.first<{ origin: unknown }>(
      "SELECT actor, user_id, origin, outcome FROM core_audit WHERE operation = 'trash.purge'",
    );
    expect({ ...audit, origin: jsonColumn(audit?.origin) }).toEqual({
      actor: "automation",
      user_id: "system",
      origin: { surface: "system", automationId: "trash.purge" },
      outcome: "ok",
    });
  });

  it("respects the deploy-time floor", async () => {
    await trashedPerson("per_01JC00000000000000000PURGE2", 40);
    await expect(
      runScheduledPurge({ ...env, APPROVAL_FLOOR: '{"automation":{"*":"deny"}}' }),
    ).rejects.toBeInstanceOf(GateDeniedError);
    expect(await exists("per_01JC00000000000000000PURGE2")).toBe(true);
  });
});

describe("runScheduledMaintenance", () => {
  it("runs storage retention after the Trash purge and caches a storage measurement", async () => {
    await rawSql.run(
      `INSERT INTO core_extension_runs (id, extension_id, kind, started_at, duration_ms, outcome)
       VALUES ('xrn_cron_old', 'example', 'tool', ?, 5, 'ok'), ('xrn_cron_new', 'example', 'tool', ?, 5, 'ok')`,
      new Date(Date.now() - 40 * DAY).toISOString(),
      new Date().toISOString(),
    );
    const result = await runScheduledMaintenance(env);
    // Retention is "forever" by default: no audit purge round, so no audit row for it.
    expect(result.audit).toMatchObject({ rounds: 0 });
    expect(result.runs).toMatchObject({ deleted: 1 });
    expect(result.compacted).toMatchObject({ compacted: 0 });
    // No erase request is overdue (stage 22): nobody is told anything.
    expect(result.eraseRequests).toEqual({ notified: 0 });
    // The HTTP surface's idempotency keys are purged after 24 hours (stage 23).
    expect(result.idempotencyKeys).toEqual({ deleted: 0, more: false });
    expect(result.storage?.tables.core_extension_runs).toBe(1);
    // The database reports its size (meta.size_after), locally too.
    expect(result.storage?.sizeBytes).toBeGreaterThan(0);
    const cached = await rawSql.first<{
      tables: string;
    }>("SELECT tables FROM core_storage_stats WHERE id = 1");
    expect(jsonColumn(cached?.tables ?? "{}")).toMatchObject({ core_extension_runs: 1 });
  });
});
