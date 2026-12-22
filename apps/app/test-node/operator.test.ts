// The operator process (stage 70 step 4): the host image's `cos operator …`, which makes the
// fleet's database and registry, and migrates every client of its environment, each all or nothing.
// Against the local Postgres, in a database of its own, with the release's own Postgres files.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPostgresPool } from "@composable-os/db/postgres";
import { testS3Bucket } from "@composable-os/db/testing/s3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EXPORTS_PREFIX,
  prefixedBucket,
  runOperator,
  serveOperator,
} from "../src/node/operator.ts";

const POSTGRES = fileURLToPath(new URL("../../../packages/db/postgres", import.meta.url));
const database = `cos_operator_${process.pid}_${Date.now().toString(36)}`;
// The suite's Postgres (packages/db/testing/postgres-url.ts): COS_POSTGRES_URL, else the local one.
const server = new URL(
  process.env.COS_POSTGRES_URL || "postgres://postgres:postgres@127.0.0.1:54329/cos",
);
const databaseUrl = (() => {
  const url = new URL(server);
  url.pathname = `/${database}`;
  return url.toString();
})();
const dir = mkdtempSync(join(tmpdir(), "cos-operator-"));
const settings = { databaseUrl, environment: "staging", postgresDir: join(dir, "postgres") };

const admin = () => {
  const url = new URL(server);
  url.pathname = "/postgres";
  return createPostgresPool(url.toString(), { max: 1 });
};

async function onDatabase<T>(run: (pool: ReturnType<typeof createPostgresPool>) => Promise<T>) {
  const pool = createPostgresPool(databaseUrl, { max: 1 });
  try {
    return await run(pool);
  } finally {
    await pool.end();
  }
}

beforeAll(() => {
  cpSync(POSTGRES, settings.postgresDir, { recursive: true });
});

afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  const pool = admin();
  try {
    await pool.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  } finally {
    await pool.end();
  }
});

describe("cos operator", () => {
  it("makes the fleet's database and registry once, and says so on a re-run", async () => {
    const first = await runOperator(settings, "prepare", [], "");
    expect(first).toEqual({ ok: true, result: { database: "made", registry: "made" } });
    const again = await runOperator(settings, "prepare", [], "");
    expect(again).toEqual({ ok: true, result: { database: "there", registry: "there" } });
  });

  it("migrates every client of its environment, and leaves the other environment's alone", async () => {
    await onDatabase((pool) =>
      pool.query(
        "SET search_path TO registry; INSERT INTO registry_clients (id, environment, status, tier) VALUES ('alpha', 'staging', 'active', 'standard'), ('bravo', 'staging', 'active', 'standard'), ('charlie', 'staging', 'paused', 'standard'), ('delta', 'live', 'active', 'standard')",
      ),
    );
    const listed = await runOperator(settings, "clients", [], "");
    expect(listed.result).toEqual({
      clients: [
        { id: "alpha", status: "active" },
        { id: "bravo", status: "active" },
        { id: "charlie", status: "paused" },
      ],
    });
    const { ok, result } = await runOperator(settings, "migrate", [], "");
    expect(ok).toBe(true);
    const clients = (result as { clients: { client: string; made: boolean; failed: unknown }[] })
      .clients;
    expect(clients.map((c) => [c.client, c.made, c.failed])).toEqual([
      ["alpha", true, null],
      ["bravo", true, null],
      ["charlie", true, null],
    ]);
    const schemas = await onDatabase((pool) =>
      pool.query<{ nspname: string }>(
        "SELECT nspname FROM pg_namespace WHERE nspname LIKE 'c\\_%' ORDER BY 1",
      ),
    );
    expect(schemas.rows.map((r) => r.nspname)).toEqual(["c_alpha", "c_bravo", "c_charlie"]);
    const recorded = await onDatabase((pool) =>
      pool.query<{ id: string; schema_version: string | null }>(
        "SELECT id, schema_version FROM registry.registry_clients ORDER BY id",
      ),
    );
    const expected = String((result as { expected: number }).expected);
    expect(recorded.rows).toEqual([
      { id: "alpha", schema_version: expected },
      { id: "bravo", schema_version: expected },
      { id: "charlie", schema_version: expected },
      { id: "delta", schema_version: null },
    ]);
  });

  it("with one client's migration failing: that client left as it was, the other two migrated, and the run failed", async () => {
    // Bravo already has what the new file makes, so the file fails there alone.
    await onDatabase((pool) => pool.query("CREATE TABLE c_bravo.x_operator_probe (id int)"));
    writeFileSync(
      join(settings.postgresDir, "migrations", "9990_operator_probe.sql"),
      "CREATE TABLE x_operator_probe (id int);\n",
    );
    const { ok, result } = await runOperator(settings, "migrate", [], "");
    expect(ok).toBe(false);
    const clients = (
      result as {
        clients: { client: string; applied: string[]; failed: { name: string } | null }[];
      }
    ).clients;
    expect(clients.map((c) => [c.client, c.applied, c.failed?.name ?? null])).toEqual([
      ["alpha", ["9990_operator_probe.sql"], null],
      ["bravo", [], "9990_operator_probe.sql"],
      ["charlie", ["9990_operator_probe.sql"], null],
    ]);
    const bravo = await onDatabase((pool) =>
      pool.query("SELECT 1 FROM c_bravo.core_migrations WHERE name = '9990_operator_probe.sql'"),
    );
    expect(bravo.rowCount).toBe(0);
    // A re-run applies nothing twice and fails only bravo again.
    const again = await runOperator(settings, "migrate", [], "");
    expect(
      (again.result as { clients: { client: string; applied: string[] }[] }).clients.map((c) => [
        c.client,
        c.applied,
      ]),
    ).toEqual([
      ["alpha", []],
      ["bravo", []],
      ["charlie", []],
    ]);
  });

  it("reports in preflight the migrations a client has that the release does not know", async () => {
    rmSync(join(settings.postgresDir, "migrations", "9990_operator_probe.sql"));
    const { ok, result } = await runOperator(settings, "preflight", ["--supported", "1"], "");
    expect(ok).toBe(true);
    const clients = (result as { clients: { client: string; unknownMigrations: string[] }[] })
      .clients;
    expect(clients.map((c) => [c.client, c.unknownMigrations])).toEqual([
      ["alpha", ["9990_operator_probe.sql"]],
      ["bravo", []],
      ["charlie", ["9990_operator_probe.sql"]],
    ]);
  });

  it("refuses a command it does not know and an environment that is neither", async () => {
    await expect(runOperator(settings, "drop", [], "")).rejects.toThrow(/operator commands/);
    await expect(
      runOperator({ ...settings, environment: "prod" }, "migrate", [], ""),
    ).rejects.toThrow(/live or staging/);
  });

  it("says what its release's Postgres files are, and which pending migrations are breaking", async () => {
    writeFileSync(
      join(settings.postgresDir, "migrations", "9991_operator_breaking.sql"),
      "-- cos: breaking\nCREATE TABLE x_operator_breaking (id int);\n",
    );
    try {
      const { result } = await runOperator(settings, "release", [], "");
      const release = result as { migrations: string[]; breaking: string[]; baseline: number };
      expect(release.migrations.at(-1)).toBe("9991_operator_breaking.sql");
      expect(release.breaking).toContain("9991_operator_breaking.sql");
      expect(release.baseline).toBeGreaterThan(0);
      const checked = await runOperator(settings, "preflight", ["--supported", "1"], "");
      const clients = (checked.result as { clients: { client: string; breaking: string[] }[] })
        .clients;
      expect(clients.map((c) => [c.client, c.breaking])).toEqual([
        ["alpha", ["9991_operator_breaking.sql"]],
        ["bravo", ["9991_operator_breaking.sql"]],
        ["charlie", ["9991_operator_breaking.sql"]],
      ]);
    } finally {
      rmSync(join(settings.postgresDir, "migrations", "9991_operator_breaking.sql"));
    }
  });

  it("runs the client commands' registry statements, one or a batch, bytes kept as bytes", async () => {
    const insert = {
      sql: "INSERT INTO registry_clients (id, environment, status, tier) VALUES (?, 'staging', 'paused', 'standard')",
      values: ["echo"],
    };
    const batch = await runOperator(
      settings,
      "registry",
      [],
      JSON.stringify({ batch: true, statements: [insert] }),
    );
    expect(batch.ok).toBe(true);
    const read = await runOperator(
      settings,
      "registry",
      [],
      JSON.stringify({
        batch: false,
        statements: [
          {
            sql: "SELECT id, status, ?::bytea AS b FROM registry_clients WHERE id = ?",
            values: [{ $bytes: "AQID" }, "echo"],
          },
        ],
      }),
    );
    expect(read.result).toEqual({
      answers: [{ results: [{ id: "echo", status: "paused", b: { $bytes: "AQID" } }], changes: 0 }],
    });
    await expect(
      runOperator(settings, "registry", [], JSON.stringify({ statements: [] })),
    ).rejects.toThrow(/statements/);
  });

  it("migrates a client from the release's own files when `cos` names them (op)", async () => {
    const { ok, result } = await runOperator(
      settings,
      "op",
      [],
      JSON.stringify({ action: "migrate", client: "echo", migrations: "release" }),
    );
    expect(ok).toBe(true);
    expect((result as { failed: unknown }).failed).toBeNull();
    expect((result as { level: { schemaVersion: number } }).level.schemaVersion).toBeGreaterThan(0);
  });

  it("serves its commands on a Unix socket until it has been quiet a while", async () => {
    const socket = join(dir, "op.sock");
    const served = serveOperator(settings, socket, 300);
    await new Promise((r) => setTimeout(r, 100));
    const call = (body: unknown) =>
      new Promise<unknown>((resolve, reject) => {
        const req = request(
          {
            socketPath: socket,
            path: "/",
            method: "POST",
            headers: { "content-type": "application/json" },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (c: Buffer) => chunks.push(c));
            res.on("end", () => resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))));
          },
        );
        req.on("error", reject);
        req.end(JSON.stringify(body));
      });
    const listed = (await call({ command: "clients" })) as {
      ok: boolean;
      result: { clients: { id: string }[] };
    };
    expect(listed.ok).toBe(true);
    expect(listed.result.clients.map((c) => c.id)).toContain("echo");
    const wrong = (await call({ command: "drop" })) as { ok: boolean; usage: boolean };
    expect(wrong).toMatchObject({ ok: false, usage: true });
    await served;
  });
});

describe("the operator's exports in the fleet's bucket", () => {
  it("keeps them under exports/, keys in and out without it", async () => {
    const whole = testS3Bucket();
    const part = `${EXPORTS_PREFIX}test-${crypto.randomUUID().slice(0, 8)}/`;
    const exports = prefixedBucket(whole, part);
    await exports.put("gym/1/manifest.json", "{}");
    expect(await whole.head(`${part}gym/1/manifest.json`)).not.toBeNull();
    expect((await exports.get("gym/1/manifest.json"))?.key).toBe("gym/1/manifest.json");
    const listed = await exports.list({ prefix: "gym/" });
    expect(listed.objects.map((o) => o.key)).toEqual(["gym/1/manifest.json"]);
    await exports.delete("gym/1/manifest.json");
    expect(await whole.head(`${part}gym/1/manifest.json`)).toBeNull();
  });
});
