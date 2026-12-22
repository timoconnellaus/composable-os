import { expectedSchemaVersion, MIGRATIONS_TABLE } from "@composable-os/db";
import { env } from "@composable-os/db/testing/env";
import type { RunnerRpc } from "@composable-os/runner/rpc";
import { describe, expect, it } from "vitest";
import { getHealth, healthResponse } from "../src/server/health.ts";
import { rawSql } from "./database.ts";

const schemaVersion = expectedSchemaVersion();
/** The last migration the schema took: the baseline's, or one after it (stage 68's 1750 to 1758). */
const lastApplied = async () =>
  (
    await rawSql.first<{ name: string }>(
      `SELECT name FROM ${MIGRATIONS_TABLE} ORDER BY id DESC LIMIT 1`,
    )
  )?.name;

describe("GET /api/health", () => {
  it("reports version, commit, migration level and a successful runner ping", async () => {
    const latest = await lastApplied();
    expect(latest).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
    const response = await healthResponse(env);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      status: "ok",
      version: "0.0.0-test",
      commit: "test",
      identityProvider: "better-auth",
      database: {
        ok: true,
        latest,
        schemaVersion,
        upToDate: true,
      },
      runner: { ok: true, worker: "cos-runner" },
    });
  });

  it("is degraded when the database is behind", async () => {
    // The version is the highest migration recorded (ADR 0002 amendment): forget the newest one.
    const newest = await rawSql.first<{ id: number; name: string }>(
      "SELECT id, name FROM core_migrations ORDER BY name DESC LIMIT 1",
    );
    await rawSql.run("DELETE FROM core_migrations WHERE id = ?", newest?.id);
    await rawSql.run("UPDATE core_meta SET value = '0' WHERE key = 'schema_version'");
    try {
      const response = await healthResponse(env);
      expect(response.status).toBe(503);
      const body = (await response.json()) as { database: { schemaVersion: number } };
      expect(body.database).toMatchObject({ ok: false });
      expect(body.database.schemaVersion).toBeLessThan(Number.parseInt(newest?.name ?? "0", 10));
    } finally {
      await rawSql.run(
        "INSERT INTO core_migrations (id, name) VALUES (?, ?)",
        newest?.id,
        newest?.name,
      );
    }
  });

  it("is degraded when the runner cannot be reached", async () => {
    const broken = {
      ...env,
      RUNNER: { fetch: () => Promise.reject(new Error("no runner")) } as unknown as RunnerRpc,
    };
    const health = await getHealth(broken);
    expect(health.status).toBe("degraded");
    expect(health.runner.ok).toBe(false);
  });
});
