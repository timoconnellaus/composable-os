// Stage 67 step 4: `rawSql` (test/database.ts), the one way a test runs raw SQL, behaves the same on
// whichever handle the run has: D1 here (vitest.config.ts), the file's schema on Postgres in
// vitest.postgres.config.ts. Over core_integration_event, a table the Postgres fixture has too.
import { describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";

const INSERT =
  "INSERT INTO core_integration_event (id, source, type, external_id, payload, occurred_at, created_at) VALUES (?, 'sync', ?, ?, '{}', ?, ?)";
const NOW = "2026-12-08T00:00:00.000Z";

describe("rawSql", () => {
  it("runs, reads one row or every row, and counts the rows a write changed", async () => {
    const type = `raw.${crypto.randomUUID()}`;
    const a = `ev_${crypto.randomUUID()}`;
    const b = `ev_${crypto.randomUUID()}`;
    expect(await rawSql.run(INSERT, a, type, "first", NOW, NOW)).toEqual({ changes: 1 });
    await rawSql.run(rawSql.statement(INSERT, b, type, "second", NOW, NOW));
    expect(
      await rawSql.first<{ external_id: string }>(
        "SELECT external_id FROM core_integration_event WHERE id = ?",
        a,
      ),
    ).toEqual({ external_id: "first" });
    expect(
      await rawSql.first("SELECT id FROM core_integration_event WHERE id = ?", "none"),
    ).toBeNull();
    expect(
      await rawSql.all<{ id: string }>(
        "SELECT id FROM core_integration_event WHERE type = ? ORDER BY external_id",
        type,
      ),
    ).toEqual([{ id: a }, { id: b }]);
    expect(
      await rawSql.run(
        "UPDATE core_integration_event SET consumed_at = ?1 WHERE type = ?2 AND created_at = ?1",
        NOW,
        type,
      ),
    ).toEqual({ changes: 2 });
  });

  it("runs a batch as one: all of it applies, or none of it", async () => {
    const type = `raw.${crypto.randomUUID()}`;
    const id = `ev_${crypto.randomUUID()}`;
    await rawSql.batch([
      rawSql.statement(INSERT, id, type, "one", NOW, NOW),
      rawSql.statement("UPDATE core_integration_event SET external_id = ? WHERE id = ?", "two", id),
    ]);
    expect(
      await rawSql.all("SELECT external_id FROM core_integration_event WHERE type = ?", type),
    ).toEqual([{ external_id: "two" }]);
    const other = `ev_${crypto.randomUUID()}`;
    await expect(
      rawSql.batch([
        rawSql.statement(INSERT, other, type, "three", NOW, NOW),
        rawSql.statement(INSERT, id, type, "four", NOW, NOW),
      ]),
    ).rejects.toThrow();
    expect(
      await rawSql.first("SELECT id FROM core_integration_event WHERE id = ?", other),
    ).toBeNull();
    await rawSql.batch([]);
  });
});
