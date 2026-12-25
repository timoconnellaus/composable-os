// The operator's commands on a fleet on Postgres (stage 67 step 11): the registry's writers over the
// registry's schema, a client's schema migrated after its baseline in one transaction (a failure
// leaves it as it was), a client removed with its registry rows all or nothing, and a client's
// schema exported and imported into another schema, checked whole. Against the local Postgres
// through the test Worker's Hyperdrive binding, in names of this run's own.

import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { createPostgresCrmDb, dropSchema } from "../src/postgres.ts";
import {
  clientDatabase,
  clientSchemaName,
  createClientSchema,
  hyperdriveConnection,
  prepareFleetDatabase,
  registryDb,
} from "../src/postgres-fleet.ts";
import {
  baselineMigrationName,
  migrateClientSchema,
  postgresLevel,
  registryStatements,
  removePostgresClient,
} from "../src/postgres-operator.ts";
import {
  exportSchemaPart,
  extensionTableProblem,
  importSchemaPart,
  type SchemaExportCursor,
  type SchemaExportPart,
} from "../src/postgres-transfer.ts";
import { dropQueryReaderStatements } from "../src/query-sql.ts";
import type { ClientId } from "../src/registry.ts";
import { addSenderDomain, listSenderDomains, verifySenderDomain } from "../src/registry-senders.ts";
import type { RegistryStatements } from "../src/registry-statements.ts";
import {
  addClientRows,
  beginOperation,
  finishOperation,
  listHostnames,
  promoteHostname,
  readClient,
  recordSchemaVersion,
  removeClientRows,
  removeHostname,
  setClientSetting,
  setClientStatus,
  staffHostnameOf,
  takeOperatorSession,
  unfinishedOperation,
  verifyHostname,
  wasRemoved,
} from "../src/registry-writes.ts";
import { env } from "../testing/env.ts";
import { baseline, read } from "../testing/postgres-baseline.ts";

const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
const registrySchema = `r${suffix}o`;
const prefix = `t${suffix}`;
const version = baseline().version;
let registry: CrmDb;
let reg: RegistryStatements;
const made: string[] = [];

const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
const rows = async <R>(db: CrmDb, text: string, parameters: unknown[] = []) =>
  (await db.query.executeQuery<R>(raw(text, parameters))).rows;
const one = async <R>(db: CrmDb, text: string, parameters: unknown[] = []) =>
  (await rows<R>(db, text, parameters))[0] as R;
const schemaExists = async (name: string) =>
  (
    await one<{ found: boolean }>(
      registry,
      "SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS found",
      [name],
    )
  ).found;
const id = (name: string) => name as ClientId;
const schemaOf = (client: string) => {
  const name = clientSchemaName(client, prefix);
  made.push(name);
  return name;
};
const newClient = (client: string) => ({
  id: client,
  environment: "live" as const,
  tier: "standard" as const,
  hostnames: [
    { hostname: `${client}.fleet.example`, surface: "staff" as const },
    { hostname: `${client}.example.com`, surface: "web" as const, verified: false },
  ],
});

beforeAll(async () => {
  await prepareFleetDatabase(connection, read("registry.sql"), { registrySchema });
  registry = registryDb(connection, registrySchema);
  reg = registryStatements(registry);
});

afterAll(async () => {
  for (const name of made) {
    const reader = dropQueryReaderStatements(name);
    await createPostgresCrmDb({ connection, schema: name }).batch([
      raw(reader.before),
      raw(`DROP SCHEMA IF EXISTS "${name}" CASCADE`),
      raw(reader.after),
    ]);
  }
  await dropSchema(connection, registrySchema);
}, 300_000);

/** A test that makes a schema from the whole baseline more than once: minutes on a loaded machine. */
const SLOW = 300_000;

describe("the registry's writers on Postgres", () => {
  it("adds a client paused, records its version, pauses and resumes it, verifies a hostname", async () => {
    await addClientRows(reg, newClient("gym-a"));
    expect(await readClient(reg, id("gym-a"))).toMatchObject({
      id: "gym-a",
      status: "paused",
      imported: false,
      schemaVersion: null,
    });
    await recordSchemaVersion(reg, id("gym-a"), version);
    expect((await readClient(reg, id("gym-a")))?.schemaVersion).toBe(version);
    expect(await setClientStatus(reg, id("gym-a"), "active", ["paused"])).toBe(true);
    expect(await setClientStatus(reg, id("gym-a"), "paused", ["active"])).toBe(true);
    expect(await setClientStatus(reg, id("gym-a"), "paused", ["active"])).toBe(false);
    expect((await readClient(reg, id("gym-a")))?.status).toBe("paused");
    const before = await listHostnames(reg, id("gym-a"));
    expect(before.find((h) => h.surface === "web")).toMatchObject({
      verified: false,
      primary: false,
    });
    await verifyHostname(reg, id("gym-a"), "gym-a.example.com");
    const after = await listHostnames(reg, id("gym-a"));
    expect(after.find((h) => h.surface === "web")).toMatchObject({ verified: true, primary: true });
    expect(await staffHostnameOf(reg, id("gym-a"))).toBe("gym-a.fleet.example");
  });

  it("takes a staff hostname on the client's own domain over from the fleet's one, and never as an allowed origin (stage 67 step 13)", async () => {
    const own = id("gym-own");
    await addClientRows(reg, {
      id: "gym-own",
      environment: "live",
      tier: "standard",
      hostnames: [
        { hostname: "admin.gym-own.example", surface: "staff", verified: false },
        { hostname: "gym-own.fleet.example", surface: "staff" },
        { hostname: "desk.gym-own.example", surface: "desk", verified: false },
      ],
    });
    expect(await staffHostnameOf(reg, own)).toBe("gym-own.fleet.example");
    await expect(removeHostname(reg, own, "gym-own.fleet.example")).rejects.toThrow(
      /staff hostname stays/,
    );
    await expect(
      setClientSetting(reg, own, "API_ALLOWED_ORIGINS", "https://admin.gym-own.example", {
        fleetDomain: "fleet.example",
      }),
    ).rejects.toThrow(/staff, desk or preview hostname/);
    await promoteHostname(reg, own, "admin.gym-own.example");
    expect(await staffHostnameOf(reg, own)).toBe("admin.gym-own.example");
    expect(await removeHostname(reg, own, "gym-own.fleet.example")).toBe(true);
    await promoteHostname(reg, own, "desk.gym-own.example");
    expect(
      (await listHostnames(reg, own)).map((h) => [h.hostname, h.surface, h.verified, h.primary]),
    ).toEqual([
      ["admin.gym-own.example", "staff", true, true],
      ["desk.gym-own.example", "desk", true, true],
    ]);
    await expect(removeHostname(reg, own, "admin.gym-own.example")).rejects.toThrow(
      /staff hostname stays/,
    );
  });

  it("keeps an operation's state as it was given, one unfinished run of a kind at a time", async () => {
    const state = { step: "rows", hostnames: ["gym-a.fleet.example"], n: 3 };
    const op = await beginOperation(reg, "add", "gym-a", state);
    await expect(beginOperation(reg, "add", "gym-a", state)).rejects.toThrow();
    expect((await unfinishedOperation(reg, "add", "gym-a"))?.state).toEqual(state);
    await finishOperation(reg, op.id, "succeeded", { ...state, step: "done" });
    expect(await unfinishedOperation(reg, "add", "gym-a")).toBeNull();
  });

  it("takes the operator's session for one holder, and over only when asked", async () => {
    const now = Date.now();
    expect(await takeOperatorSession(reg, "holder-aaaa", "add", 60_000, { now })).toEqual({
      taken: true,
    });
    const refused = await takeOperatorSession(reg, "holder-bbbb", "remove", 60_000, { now });
    expect(refused).toMatchObject({ taken: false, held: { command: "add", until: now + 60_000 } });
    expect(
      await takeOperatorSession(reg, "holder-bbbb", "remove", 60_000, { now, takeOver: true }),
    ).toEqual({ taken: true });
  });

  it("adds and verifies a sender domain, then removes the client for good", async () => {
    await addSenderDomain(reg, id("gym-a"), "mail.gym-a.example");
    await verifySenderDomain(reg, id("gym-a"), "mail.gym-a.example");
    expect(await listSenderDomains(reg, id("gym-a"))).toMatchObject([
      { domain: "mail.gym-a.example", verified: true },
    ]);
    await removeClientRows(reg, id("gym-a"));
    expect(await readClient(reg, id("gym-a"))).toBeNull();
    expect(await wasRemoved(reg, "gym-a")).toBe(true);
    await expect(addClientRows(reg, newClient("gym-a"))).rejects.toThrow();
  });
});

describe("a client's schema after its baseline", () => {
  it("records the baseline it was made from, and its version is the baseline's", async () => {
    schemaOf("gym-m");
    await createClientSchema(connection, "gym-m", baseline(), { prefix });
    const level = await postgresLevel(clientDatabase(connection, "gym-m", { prefix }), version);
    expect(level).toEqual({
      latest: baselineMigrationName(version),
      applied: 1,
      schemaVersion: version,
      expectedSchemaVersion: version,
      upToDate: true,
    });
  });

  it("applies the files it has not recorded, by name, in one transaction", async () => {
    const db = clientDatabase(connection, "gym-m", { prefix });
    const top = version + 100;
    const migrations = [
      { name: `${top}_a_thing.sql`, queries: ["CREATE TABLE core_thing (id text PRIMARY KEY)"] },
      // A number block below the baseline's: still after it, since it is not recorded.
      { name: "1755_low_block.sql", queries: ["CREATE TABLE core_low (id text PRIMARY KEY)"] },
    ];
    const report = await migrateClientSchema(db, migrations, { expected: top });
    expect(report.failed).toBeNull();
    expect(report.applied).toEqual(["1755_low_block.sql", `${top}_a_thing.sql`]);
    expect(report.level).toMatchObject({ schemaVersion: top, applied: 3, upToDate: true });
    expect((await migrateClientSchema(db, migrations, { expected: top })).applied).toEqual([]);
  });

  it("leaves the schema exactly as it was when a file fails", async () => {
    const db = clientDatabase(connection, "gym-m", { prefix });
    const top = version + 100;
    const report = await migrateClientSchema(
      db,
      [
        { name: `${top + 1}_fine.sql`, queries: ["CREATE TABLE core_other (id text)"] },
        {
          name: `${top + 2}_broken.sql`,
          queries: [
            "ALTER TABLE core_settings ADD COLUMN extra text",
            "ALTER TABLE core_nothing ADD COLUMN x text",
          ],
        },
      ],
      { expected: top + 2 },
    );
    expect(report.applied).toEqual([]);
    expect(report.failed?.name).toBe(`${top + 2}_broken.sql`);
    expect(report.level).toMatchObject({ schemaVersion: top, applied: 3, upToDate: false });
    expect(
      await one<{ t: string | null }>(db, "SELECT to_regclass('core_other')::text AS t"),
    ).toEqual({
      t: null,
    });
    expect(
      await one<{ n: number }>(
        db,
        "SELECT count(*)::bigint AS n FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'core_settings' AND column_name = 'extra'",
      ),
    ).toEqual({ n: 0 });
  });
});

describe("removing a client: its schema and its registry rows, all or nothing", () => {
  it("drops the schema and the rows together", async () => {
    await addClientRows(reg, newClient("gym-r"));
    const schema = schemaOf("gym-r");
    await createClientSchema(connection, "gym-r", baseline(), { prefix });
    expect(await removePostgresClient(connection, "gym-r", { registrySchema, prefix })).toBe(true);
    expect(await schemaExists(schema)).toBe(false);
    expect(await readClient(reg, id("gym-r"))).toBeNull();
    expect(await wasRemoved(reg, "gym-r")).toBe(true);
  });

  it("keeps both when the registry's part fails", async () => {
    await addClientRows(reg, newClient("gym-stuck"));
    const schema = schemaOf("gym-stuck");
    await createClientSchema(connection, "gym-stuck", baseline(), { prefix });
    // A refusal at the batch's last statement, the registry row's delete.
    await registry.batch([
      raw(
        "CREATE FUNCTION test_refuse_stuck() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.id = 'gym-stuck' THEN RAISE EXCEPTION 'stuck'; END IF; RETURN OLD; END; $$",
      ),
      raw(
        "CREATE TRIGGER test_refuse_stuck BEFORE DELETE ON registry_clients FOR EACH ROW EXECUTE FUNCTION test_refuse_stuck()",
      ),
    ]);
    await expect(
      removePostgresClient(connection, "gym-stuck", { registrySchema, prefix }),
    ).rejects.toThrow();
    expect(await schemaExists(schema)).toBe(true);
    expect(await readClient(reg, id("gym-stuck"))).not.toBeNull();
    expect(await listHostnames(reg, id("gym-stuck"))).toHaveLength(2);
  });
});

describe("export and import between schemas", { timeout: SLOW }, () => {
  let parts: SchemaExportPart[] = [];
  const fingerprint = (db: CrmDb) =>
    one<{ widgets: string; settings: string; meta: string; n: number }>(
      db,
      `SELECT (SELECT md5(string_agg(to_jsonb(w)::text, ',' ORDER BY id)) FROM x_widget w) AS widgets,
        (SELECT md5(string_agg(to_jsonb(s)::text, ',' ORDER BY key)) FROM core_settings s) AS settings,
        (SELECT value FROM core_meta WHERE key = 'schema_version') AS meta,
        (SELECT count(*) FROM x_widget)::bigint AS n`,
    );

  beforeAll(async () => {
    schemaOf("gym-x");
    await createClientSchema(connection, "gym-x", baseline(), { prefix });
    const source = clientDatabase(connection, "gym-x", { prefix });
    await source.batch([
      raw("CREATE SEQUENCE x_widget_number_seq START WITH 1001"),
      raw(
        "CREATE TABLE x_widget (id text COLLATE \"C\" PRIMARY KEY, n bigint NOT NULL DEFAULT 0, big bigint, flag boolean NOT NULL DEFAULT false, at timestamptz, data jsonb, f double precision, note text, number text COLLATE \"C\" DEFAULT ('W-' || nextval('x_widget_number_seq')))",
      ),
      raw("ALTER SEQUENCE x_widget_number_seq OWNED BY x_widget.number"),
      raw("CREATE INDEX x_widget_n ON x_widget (n) WHERE flag"),
      raw(
        "INSERT INTO x_widget (id, n, big, flag, at, data, f, note) SELECT 'w' || lpad(i::text, 5, '0'), i, 9007199254740993 + i, i % 2 = 0, '2026-12-08T00:00:00Z'::timestamptz + i * interval '1 minute', jsonb_build_object('i', i, 'big', 12345678901234567890::numeric), 0.1 + 0.2 * i, 'it''s ' || chr(233) FROM generate_series(1, 2500) i",
      ),
      // Two numbers whose records are gone, which are never given again (ADR 1870).
      raw("INSERT INTO x_widget (id) VALUES ('gone-1'), ('gone-2')"),
      raw("DELETE FROM x_widget WHERE id LIKE 'gone-%'"),
      raw(
        "UPDATE core_settings SET value = '\"changed\"' WHERE key = (SELECT min(key) FROM core_settings)",
      ),
    ]);
    let cursor: SchemaExportCursor | null = null;
    parts = [];
    do {
      const { part, next } = await exportSchemaPart(source, cursor, {
        partBytes: 60_000,
        pageRows: 700,
      });
      parts.push(part);
      cursor = next;
    } while (cursor);
  }, SLOW);

  it("takes several parts, the source first and the counts last", () => {
    expect(parts.length).toBeGreaterThan(2);
    expect(parts[0]?.source).toMatchObject({
      schemaVersion: version,
      migrations: [baselineMigrationName(version)],
      extensionTables: [expect.objectContaining({ name: "x_widget", primaryKey: ["id"] })],
    });
    expect(parts.at(-1)?.counts?.x_widget).toBe(2500);
    expect(parts.every((p, i) => p.index === i && p.last === (i === parts.length - 1))).toBe(true);
  });

  it("imports into another schema with every value as it was, a part given again skipped", async () => {
    schemaOf("gym-y");
    const options = { baseline: baseline(), migrations: [], prefix };
    const [first, second, ...rest] = parts as [
      SchemaExportPart,
      SchemaExportPart,
      ...SchemaExportPart[],
    ];
    expect(await importSchemaPart(connection, "gym-y", first, options)).toEqual({
      applied: true,
      done: false,
    });
    expect(await importSchemaPart(connection, "gym-y", first, options)).toEqual({
      applied: false,
      done: false,
    });
    if (rest.length) {
      await expect(
        importSchemaPart(connection, "gym-y", rest.at(-1) as SchemaExportPart, options),
      ).rejects.toThrow(/part 1 is due/);
    }
    let last = await importSchemaPart(connection, "gym-y", second, options);
    for (const part of rest) last = await importSchemaPart(connection, "gym-y", part, options);
    expect(last).toEqual({ applied: true, done: true });
    const source = clientDatabase(connection, "gym-x", { prefix });
    const target = clientDatabase(connection, "gym-y", { prefix });
    expect(await fingerprint(target)).toEqual(await fingerprint(source));
    expect(
      await one(
        target,
        "SELECT big::text AS big, data->>'big' AS json FROM x_widget WHERE id = 'w00001'",
      ),
    ).toEqual({ big: "9007199254740994", json: "12345678901234567890" });
    expect(
      await one(
        target,
        "SELECT to_regclass('x_widget_n') IS NOT NULL AS made, to_regclass('_cos_import') IS NULL AS gone",
      ),
    ).toEqual({ made: true, gone: true });
    // The next number goes on from the last one given, not from the last record there.
    expect(await one(target, "INSERT INTO x_widget (id) VALUES ('next') RETURNING number")).toEqual(
      {
        number: "W-3503",
      },
    );
    expect(
      await one(target, "SELECT pg_get_serial_sequence('x_widget', 'number') IS NOT NULL AS owned"),
    ).toEqual({ owned: true });
    expect(await postgresLevel(target, version)).toMatchObject({
      schemaVersion: version,
      upToDate: true,
    });
    expect(
      await importSchemaPart(connection, "gym-y", parts.at(-1) as SchemaExportPart, options),
    ).toEqual({ applied: false, done: true });
  });

  it("keeps nothing of the last part when a count differs, and refuses a client with a schema", async () => {
    schemaOf("gym-z");
    const options = { baseline: baseline(), migrations: [], prefix };
    const tampered = parts.map((p) =>
      p.last ? { ...p, counts: { ...p.counts, x_widget: 2501 } } : p,
    );
    for (const part of tampered.slice(0, -1)) {
      await importSchemaPart(connection, "gym-z", part, options);
    }
    await expect(
      importSchemaPart(connection, "gym-z", tampered.at(-1) as SchemaExportPart, options),
    ).rejects.toThrow();
    const target = clientDatabase(connection, "gym-z", { prefix });
    expect(await one<{ next: number }>(target, "SELECT next FROM _cos_import")).toEqual({
      next: parts.length - 1,
    });
    await expect(
      importSchemaPart(connection, "gym-x", parts[0] as SchemaExportPart, options),
    ).rejects.toThrow(/has a schema already/);
  });

  it("refuses a last part that does not say where a numbered column's count is", async () => {
    schemaOf("gym-v");
    const options = { baseline: baseline(), migrations: [], prefix };
    const last = parts.at(-1) as SchemaExportPart;
    for (const part of parts.slice(0, -1)) {
      await importSchemaPart(connection, "gym-v", part, options);
    }
    await expect(
      importSchemaPart(connection, "gym-v", { ...last, sequences: {} }, options),
    ).rejects.toThrow(/the export does not say where x_widget_\w+ is/);
    for (const at of [{ value: 1.5, called: true }, { value: 3502 }, null]) {
      const sequences = { x_widget_number_seq: at } as never;
      await expect(
        importSchemaPart(connection, "gym-v", { ...last, sequences }, options),
      ).rejects.toThrow(/a part's sequences/);
    }
    // Nothing of a refused part was kept: the export as it was made still finishes.
    expect(await importSchemaPart(connection, "gym-v", last, options)).toMatchObject({
      done: true,
    });
  });

  it("refuses an export of another baseline, and an extension table it cannot check", async () => {
    const options = { baseline: baseline(), migrations: [], prefix };
    const first = parts[0] as SchemaExportPart;
    const other: SchemaExportPart = {
      ...first,
      source: {
        ...(first.source as NonNullable<SchemaExportPart["source"]>),
        migrations: ["0001_baseline.sql"],
      },
    };
    await expect(importSchemaPart(connection, "gym-w", other, options)).rejects.toThrow(
      /this code makes/,
    );
    expect(await schemaExists(clientSchemaName("gym-w", prefix))).toBe(false);
    for (const text of [
      "(SELECT 1)",
      "('W-'::text || nextval('core_audit_id_seq'::regclass))",
      "('W-'::text || pg_sleep(1))",
    ]) {
      expect(
        extensionTableProblem({
          name: "x_bad",
          columns: [{ name: "id", type: "text", notNull: true, default: text }],
          primaryKey: ["id"],
          indexes: [],
          foreignKeys: [],
        }),
      ).toMatch(/default/);
    }
  });
});
