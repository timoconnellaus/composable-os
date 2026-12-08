// A database's views made again from the host's own definitions (stage 66 step 7, review of #526
// N3): what an import runs, since no view's text is taken from an export; and the imported
// extension state checked before any view is built from it (review of #530, R3). On both databases
// (stage 67 step 9): on Postgres a view's text is `pg_get_viewdef`'s, in the order the views were
// made, and an emptied schema is built again from the baseline.
import { env } from "cloudflare:workers";
import { applyMigrations, CORE_SCHEMA_VERSION, catalogue } from "@composable-os/db";
import { beforeEach, describe, expect, it } from "vitest";
import { ImportedStateRefused, rebuildRecordViews } from "../src/extensions/record-views.ts";
import { db, dialect, type RawStatement, rawSql } from "./database.ts";

/** The database's views with the text that makes each, in the order they can be made. */
const views = async (): Promise<{ name: string; sql: string }[]> =>
  dialect === "postgres"
    ? rawSql.all(
        `SELECT c.relname AS name,
           'CREATE VIEW ' || quote_ident(c.relname) || ' AS ' || pg_catalog.pg_get_viewdef(c.oid) AS sql
         FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = current_schema() AND c.relkind = 'v' ORDER BY c.oid`,
      )
    : rawSql.all("SELECT name, sql FROM sqlite_master WHERE type = 'view' ORDER BY name");
/** Views by name, to compare two lists whatever order each was read in. */
const names = (list: { name: string }[]) => list.map((v) => v.name).sort();
const tableCount = async () => (await catalogue(db, ["table"])).length;

/** The database made again after a refusal emptied it: migrated (D1), or built again (Postgres). */
async function remake(): Promise<void> {
  if (dialect !== "postgres") {
    await applyMigrations(env.DB, env.TEST_MIGRATIONS);
    return;
  }
  const { schema } = await import("./postgres/schema.ts");
  const { buildSchema, dropBuiltSchema } = await import(
    "@composable-os/db/testing/postgres-baseline"
  );
  const url = (env as unknown as { HYPERDRIVE: { connectionString: string } }).HYPERDRIVE
    .connectionString;
  await dropBuiltSchema(url, schema);
  await buildSchema(url, schema, { schemaVersion: CORE_SCHEMA_VERSION });
}

const now = "2026-11-28T00:00:00Z";
const object = (name: string, extension: string, local: string, table: string, definition = {}) =>
  rawSql.statement(
    "INSERT INTO core_extension_objects (name, extension_id, local_name, table_name, status, definition, created_at, updated_at) VALUES (?, ?, ?, ?, 'active', ?, ?, ?)",
    name,
    extension,
    local,
    table,
    JSON.stringify(definition),
    now,
    now,
  );
const field = (
  extension: string,
  on: string,
  local: string,
  table: string,
  column: string | null,
  definition: Record<string, unknown> = {},
) =>
  rawSql.statement(
    "INSERT INTO core_extension_fields (extension_id, object, local_name, name, table_name, column_name, type, definition, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'text', ?, 'active', ?, ?)",
    extension,
    on,
    local,
    local,
    table,
    column,
    JSON.stringify({ type: "text", ...definition }),
    now,
    now,
  );
const statement = (sql: string) => rawSql.statement(sql);
/** Postgres drops a view another reads only with CASCADE; SQLite has no CASCADE. */
const CASCADE = dialect === "postgres" ? " CASCADE" : "";

// Each refusal empties the database: every test starts from the host's migrations again.
beforeEach(async () => {
  if ((await tableCount()) < 5) await remake();
}, 120_000);

describe("rebuildRecordViews", () => {
  it("drops every view, makes the core ones given, then every record view from the extensions' state", async () => {
    const before = await views();
    expect(before.find((v) => v.name === "rec_person")).toBeTruthy();
    // The host's own definitions, as an import takes them from its migrations.
    const coreViews = before;
    // An imported database's own views: a replaced record view, and two of its own.
    await rawSql.batch([
      statement(`DROP VIEW rec_person${CASCADE}`),
      statement("CREATE VIEW rec_person AS SELECT 'replaced' AS id"),
      statement("CREATE VIEW rec_other AS SELECT * FROM core_settings"),
      statement("CREATE VIEW x_v AS SELECT * FROM core_settings"),
    ]);
    const made = await rebuildRecordViews(db, coreViews);
    const after = await views();
    expect(after.map((v) => v.name)).not.toContain("rec_other");
    expect(after.map((v) => v.name)).not.toContain("x_v");
    expect(after.find((v) => v.name === "rec_person")?.sql).not.toContain("replaced");
    expect(names(after)).toEqual(names(before));
    expect(made.views).toBe(before.length);
  });

  it("builds record views from imported state that is the reconciler's shape", async () => {
    const coreViews = await views();
    await rawSql.batch([
      statement(
        "CREATE TABLE x_shop_item (id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, updated_by TEXT, deleted_at TEXT, deleted_by TEXT, title TEXT)",
      ),
      object("shop.item", "shop", "item", "x_shop_item"),
      field("shop", "shop.item", "title", "x_shop_item", "title"),
    ]);
    await rebuildRecordViews(db, coreViews);
    expect((await views()).map((v) => v.name)).toContain("rec_x_shop_item");
    await rawSql.batch([
      statement("DELETE FROM core_extension_fields"),
      statement("DELETE FROM core_extension_objects"),
      statement(`DROP VIEW IF EXISTS rec_x_shop_item${CASCADE}`),
      statement("DROP TABLE x_shop_item"),
    ]);
  });

  // The reviewer's three probes (review of #530, R3): imported rows aiming a view at core tables.
  const probes: [string, (() => RawStatement)[]][] = [
    [
      "an object over core_person with a field on display_name",
      [
        () => object("evil.thing", "evil", "thing", "core_person"),
        () => field("evil", "evil.thing", "name", "core_person", "display_name"),
      ],
    ],
    [
      "an object over core_session with a field on token",
      [
        () => object("evil.sess", "evil", "sess", "core_session"),
        () => field("evil", "evil.sess", "token", "core_session", "token"),
      ],
    ],
    [
      "a publishable object over core_session",
      [
        () => object("evil.sess", "evil", "sess", "core_session", { publishable: true }),
        () => field("evil", "evil.sess", "token", "core_session", "token"),
      ],
    ],
    [
      "a legitimate object with a field read from a core table",
      [
        () => statement("CREATE TABLE x_ok_thing (id TEXT PRIMARY KEY NOT NULL, deleted_at TEXT)"),
        () => object("ok.thing", "ok", "thing", "x_ok_thing"),
        () => field("ok", "ok.thing", "token", "core_session", "token"),
      ],
    ],
    [
      "a field on a column its table does not have",
      [
        () => statement("CREATE TABLE x_ok_thing (id TEXT PRIMARY KEY NOT NULL, deleted_at TEXT)"),
        () => object("ok.thing", "ok", "thing", "x_ok_thing"),
        () => field("ok", "ok.thing", "token", "x_ok_thing", "token"),
      ],
    ],
    [
      "a relation to an object the import does not have",
      [
        () =>
          statement(
            "CREATE TABLE x_ok_thing (id TEXT PRIMARY KEY NOT NULL, deleted_at TEXT, other TEXT)",
          ),
        () => object("ok.thing", "ok", "thing", "x_ok_thing"),
        () => field("ok", "ok.thing", "other", "x_ok_thing", "other", { to: "evil.sess" }),
      ],
    ],
  ];
  for (const [what, rows] of probes) {
    it(`refuses, and empties the database, imported state with ${what}`, async () => {
      const coreViews = await views();
      await rawSql.batch(rows.map((row) => row()));
      const error = await rebuildRecordViews(db, coreViews).catch((e) => e);
      expect(error).toBeInstanceOf(ImportedStateRefused);
      expect(String(error)).toMatch(/refused and the database emptied/);
      const left = (await catalogue(db)).filter(
        (entry) => entry.name.startsWith("core_") || entry.name.startsWith("x_"),
      );
      expect(left.map((entry) => entry.name)).toEqual([]);
    }, 120_000);
  }
});
