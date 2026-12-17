import { env } from "cloudflare:workers";
import { expectedSchemaVersion } from "@composable-os/db";
import { describe, expect, it } from "vitest";
import { getHealth, healthResponse } from "../src/server/health.ts";
import { rawSql } from "./database.ts";

const schemaVersion = expectedSchemaVersion();
// The newest migration, whatever it is called: a migration after the baseline has its own name.
const latest = expect.stringMatching(new RegExp(`^${schemaVersion}_.+\\.sql$`));

describe("GET /api/health", () => {
  it("reports version, commit, migration level and a successful runner ping", async () => {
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
      RUNNER: { fetch: () => Promise.reject(new Error("no runner")) } as unknown as Fetcher,
    };
    const health = await getHealth(broken);
    expect(health.status).toBe("degraded");
    expect(health.runner.ok).toBe(false);
  });
});
