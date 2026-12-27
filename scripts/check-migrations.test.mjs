import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BREAKING_MARK,
  check,
  editedStart,
  forbiddenNames,
  sharedNumbers,
  unmarkedChanges,
} from "./check-migrations.mjs";

test("the mark is packages/db's", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../packages/db/src/postgres-files.ts", import.meta.url)),
    "utf8",
  );
  assert.ok(source.includes(`export const BREAKING_MARK = "${BREAKING_MARK}";`));
});

test("refuses a drop, a rename and a tightened constraint without the mark", () => {
  const what = (sql) => unmarkedChanges(sql).map((c) => c.what);
  assert.deepEqual(what("DROP TABLE core_x;"), ["drops a table"]);
  assert.deepEqual(what("ALTER TABLE core_x DROP COLUMN y;"), ["drops a column"]);
  assert.deepEqual(what("ALTER TABLE core_x DROP y;"), ["drops a column"]);
  assert.deepEqual(what("ALTER TABLE core_x RENAME COLUMN a TO b;"), ["renames"]);
  assert.deepEqual(what("ALTER TABLE core_x ALTER COLUMN a TYPE bigint;"), [
    "changes a column's type",
  ]);
  assert.deepEqual(what("ALTER TABLE core_x ALTER COLUMN a SET NOT NULL;"), [
    "makes a column NOT NULL",
  ]);
  assert.deepEqual(what("ALTER TABLE core_x ADD CONSTRAINT c CHECK (a > 0);"), [
    "adds a constraint to a table that exists",
  ]);
  assert.deepEqual(what("ALTER TABLE core_x ADD COLUMN a text NOT NULL;"), [
    "adds a NOT NULL column with no default",
  ]);
});

test("lets additive changes and the marked ones through", () => {
  const sql = `
CREATE TABLE core_new (id text PRIMARY KEY, v text NOT NULL, CHECK (v <> ''));
ALTER TABLE core_x ADD COLUMN a text;
ALTER TABLE core_x ADD COLUMN b text NOT NULL DEFAULT '';
ALTER TABLE core_x ALTER COLUMN c DROP NOT NULL;
ALTER TABLE core_x DROP CONSTRAINT old_check;
DROP TRIGGER IF EXISTS t ON core_x;
DROP INDEX IF EXISTS core_x_i;
DROP VIEW IF EXISTS rec_x;
ALTER TABLE core_new ADD FOREIGN KEY (v) REFERENCES core_x (id);
-- DROP TABLE core_y; (a comment)
`;
  assert.deepEqual(unmarkedChanges(sql), []);
  assert.deepEqual(unmarkedChanges(`${BREAKING_MARK}\nDROP TABLE core_x;`), []);
});

test("refuses an extension's table, a reconciler's view and a schema's name", () => {
  for (const text of [
    "ALTER TABLE x_deals_deal ADD COLUMN a text;",
    "DROP INDEX x_deals_idx;",
    "TRUNCATE x_deals_deal;",
    "COMMENT ON COLUMN x_deals_deal.a IS 'b';",
    "DROP TABLE core_a, x_deals_deal;",
    "DO $$ BEGIN EXECUTE 'ALTER TABLE x_deals_deal ADD COLUMN a text'; END $$;",
  ])
    assert.equal(forbiddenNames(text).length, 1, text);
  assert.deepEqual(forbiddenNames("ALTER TABLE core_a ADD COLUMN x_pos bigint;"), []);
  assert.equal(forbiddenNames("CREATE OR REPLACE VIEW rec_person AS SELECT 1;").length, 1);
  assert.equal(forbiddenNames("ALTER TABLE public.core_person ADD COLUMN a text;").length, 1);
  assert.equal(forbiddenNames('ALTER TABLE "public"."core_person" ADD a text;').length, 1);
  assert.equal(forbiddenNames("INSERT INTO c_gym.core_person (id) VALUES ('a');").length, 1);
  assert.deepEqual(
    forbiddenNames("/* x_deals */ SELECT c_guard.id, x_axis FROM core_guard c_guard;"),
    [],
  );
  assert.deepEqual(
    forbiddenNames(`-- x_deals_deal is not ours
CREATE OR REPLACE VIEW rec_allowance AS SELECT a.prefix_hash, tax_code FROM core_allowance a;
CREATE VIEW core_base_person AS SELECT id FROM core_person WHERE kind <> 'x_deals';`),
    [],
  );
});

test("refuses two migrations with one number", () => {
  assert.equal(sharedNumbers(["2000_a.sql", "2000_b.sql", "2001_c.sql"]).length, 1);
  assert.deepEqual(sharedNumbers(["2000_a.sql", "2001_c.sql"]), []);
});

test("refuses an edited baseline", () => {
  const dir = mkdtempSync(join(tmpdir(), "cos-migrations-"));
  writeFileSync(join(dir, "baseline.sql"), "CREATE TABLE core_x (id text);");
  writeFileSync(join(dir, "seeds.sql"), "");
  assert.equal(editedStart(dir).length, 2);
  rmSync(dir, { recursive: true });
  assert.deepEqual(
    editedStart(fileURLToPath(new URL("../packages/db/postgres", import.meta.url))),
    [],
  );
});

test("the repository's migrations pass", () => {
  assert.deepEqual(
    check(fileURLToPath(new URL("../packages/db/postgres/migrations", import.meta.url))),
    [],
  );
});
