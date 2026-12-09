// The deployment database on a real Postgres (stage 67 step 12): a single client's schema made
// from the repository's baseline before traffic, its state, runs and kill switch where the host
// reads them, and migrations after the baseline all in one transaction. Runs against the local
// container (node scripts/postgres.mjs, COS_POSTGRES_URL) and CI's service; skipped on a machine
// with neither, never in CI.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createPostgresPool } from "@composable-os/db/postgres";
import { QUERY_FUNCTION } from "@composable-os/db/query-reader";
import { dropQueryReaderStatements } from "@composable-os/db/query-sql";
import { afterAll, describe, expect, it } from "vitest";
import { openBundle } from "../src/bundle.ts";
import type { DeploymentState } from "../src/deploy.ts";
import { openPostgresDeployment } from "../src/postgres-database.ts";
import { buildFixtureRelease } from "../src/testing/index.ts";

const URL_ = process.env.COS_POSTGRES_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/cos";
const SCHEMA = `t_deploy_${process.pid}_${Date.now().toString(36)}`;

async function reachable(): Promise<boolean> {
  const pool = createPostgresPool(URL_, { max: 1 });
  try {
    const client = await Promise.race([
      pool.connect(),
      new Promise<never>((_, no) => setTimeout(() => no(new Error("timeout")), 3000)),
    ]);
    client.release();
    return true;
  } catch {
    return false;
  } finally {
    await pool.end().catch(() => {});
  }
}
const up = await reachable();
if (!up && process.env.CI) throw new Error(`CI has no Postgres at ${new URL(URL_).host}`);

function postgresFiles(extra: Record<string, string> = {}): Record<string, string> {
  const dir = join(import.meta.dirname, "../../db/postgres");
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir))
    if (name.endsWith(".sql")) out[name] = readFileSync(join(dir, name), "utf8");
  for (const name of readdirSync(join(dir, "triggers"))) {
    out[`triggers/${name}`] = readFileSync(join(dir, "triggers", name), "utf8");
  }
  return { ...out, ...extra };
}

describe.skipIf(!up)("a single client's deployment database on Postgres", () => {
  const db = openPostgresDeployment(URL_, { fleet: false, schema: SCHEMA });
  afterAll(async () => {
    const pool = createPostgresPool(URL_, { max: 1 });
    const reader = dropQueryReaderStatements(SCHEMA);
    await pool.query(
      [
        "BEGIN",
        reader.before,
        `DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`,
        reader.after,
        "COMMIT",
      ].join(";\n"),
    );
    await pool.end();
    await db.close();
  });

  it("is made from the baseline, keeps its state and runs, and migrates all or nothing", async () => {
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", postgres: postgresFiles() })).bundle,
    );
    expect(await db.readState()).toBeNull();
    await db.prepare(bundle);
    await db.prepare(bundle); // again: found, not made twice
    const applied = await db.appliedMigrations();
    expect(applied).toHaveLength(1);
    expect(applied[0]).toMatch(/^\d{4,}_baseline\.sql$/);
    // Its query reader, which dashboards and the assistant's SQL run as (stage 67 step 8).
    const pool = createPostgresPool(URL_, { max: 1 });
    const reader = await pool.query(
      `SELECT p.prosecdef AS definer FROM pg_catalog.pg_proc p
       JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = $1 AND p.proname = $2`,
      [SCHEMA, QUERY_FUNCTION],
    );
    await pool.end();
    expect(reader.rows).toEqual([{ definer: true }]);

    const state = {
      version: "1.0.0",
      accountId: "a",
      postgres: { hyperdrive: { id: "h", name: "n" }, schema: SCHEMA },
    };
    await db.writeState(state as unknown as DeploymentState);
    expect(await db.readState()).toEqual(state);

    const kill = db.killSwitch();
    expect(await kill.read()).toBe(false);
    await kill.write(true);
    expect(await kill.read()).toBe(true);

    const run = {
      id: "upd_1",
      kind: "update" as const,
      from_version: "1.0.0",
      to_version: "1.1.0",
      status: "running" as const,
      step: null,
      bookmark: null,
      bundle_digest: null,
      preflight: JSON.stringify({ migrations: ["1900_a.sql"] }),
      error: null,
      started_by: null,
      surface: "cli" as const,
      started_at: "2026-12-08T00:00:00.000Z",
      finished_at: null,
    };
    await db.saveRun(run);
    await db.saveRun({ ...run, status: "succeeded" });
    const [kept] = await db.runs(5);
    expect(kept).toMatchObject({ id: "upd_1", status: "succeeded" });
    expect(JSON.parse(kept?.preflight ?? "{}")).toEqual({ migrations: ["1900_a.sql"] });

    // The mobile app's builds (stage 63): the baseline has no core_app_build until stage 63 step 4
    // adds it, so nothing is recorded yet.
    expect(await db.appBuilds().read("staging", 10)).toBeNull();

    const failing = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          postgres: postgresFiles({
            "migrations/1900_a.sql": "CREATE TABLE x_step12_a (id text PRIMARY KEY);\n",
            "migrations/1901_b.sql": "SELECT no_such_function();\n",
          }),
        })
      ).bundle,
    );
    await expect(db.migrate(failing)).rejects.toThrow();
    expect(await db.appliedMigrations()).toHaveLength(1);

    const good = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          postgres: postgresFiles({
            "migrations/1900_a.sql": "CREATE TABLE x_step12_a (id text PRIMARY KEY);\n",
          }),
        })
      ).bundle,
    );
    expect(await db.migrate(good)).toEqual(["1900_a.sql"]);
    expect(await db.migrate(good)).toEqual([]);
  }, 120_000);
});
