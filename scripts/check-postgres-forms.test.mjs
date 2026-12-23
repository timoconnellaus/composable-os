// Proves step 5's lint check (stage 67, scripts/check-postgres-forms.mjs) finds each SQLite-only
// form where SQL is written, not in comments or code, counts a fork's SQLite half apart, and puts
// files in their areas. Run by `pnpm lint` with `node --test`.
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  areaOf,
  columnKinds,
  FORMS,
  formsIn,
  report,
  SILENT_FORMS,
  silentFormsIn,
  silentReport,
} from "./check-postgres-forms.mjs";

const kinds = columnKinds(
  [
    "table\tcolumn\tsqlite\tpostgres\trule\tnote",
    "core_x\tlive\tINTEGER\tboolean\tflag\t",
    "core_x\tpayload\tTEXT\tjsonb\tjson\t",
    "core_x\tcount\tINTEGER\tbigint\tint\t",
    "core_y\tcount\tINTEGER\tboolean\tflag\t",
  ].join("\n"),
);
const forms = (text) => formsIn(text, kinds).map((f) => `${f.form}${f.forked ? " (fork)" : ""}`);

test("a column is a flag only where every table makes it boolean", () => {
  assert.deepEqual([...kinds.booleans], ["live"]);
  assert.deepEqual([...kinds.jsonb], ["payload"]);
});

test("each SQL form is found in strings and templates", () => {
  const sql = [
    "json_extract(x, '$.a')",
    "FROM json_each(?)",
    "INSERT OR REPLACE INTO t",
    "strftime('%Y', at)",
    "instr(a, b)",
    "ifnull(a, 0)",
    "group_concat(a)",
    "printf('%04d', n)",
    "FROM sqlite_master",
    "PRAGMA foreign_keys",
    "name GLOB 'x_*'",
    "ORDER BY name COLLATE NOCASE",
    "WHERE t.live = 1",
  ];
  for (const text of sql) {
    assert.equal(forms(`const q = "${text}";`).length, 1, text);
    assert.equal(
      forms(`const q = sql\`SELECT \${a} ${text.replaceAll("$", "\\$")}\`;`).length,
      1,
      text,
    );
  }
  assert.deepEqual(forms("const q = 'WHERE count = 1 AND live <> 0';"), ["flag = 0/1 in SQL"]);
});

test("code forms are found in code, and nothing in comments", () => {
  assert.deepEqual(forms("const v = JSON.parse(row.payload as string);"), [
    "JSON.parse of a jsonb column",
  ]);
  assert.deepEqual(forms("const v = JSON.parse(row.other);"), []);
  assert.deepEqual(forms("const on = row.live === 1 || 0 !== r['live'];"), [
    "flag === 0/1 in code",
    "flag === 0/1 in code",
  ]);
  assert.deepEqual(
    forms("// json_extract(x) and INSERT OR IGNORE\n/* PRAGMA x */ const a = 1;"),
    [],
  );
  assert.deepEqual(forms("const glob = instr; const live = 1;"), []);
});

test("a fork's SQLite half is counted apart", () => {
  assert.deepEqual(
    forms("const q = dialectSql(db, { postgres: () => sql`a`, sqlite: () => sql`json_each(x)` });"),
    ["json_each (fork)"],
  );
  assert.deepEqual(forms("if (onPostgres(db)) { a(); } else { q = 'json_extract(x)'; }"), [
    "json_extract (fork)",
  ]);
  assert.deepEqual(forms("if (!onPostgres(db)) { q = 'json_extract(x)'; }"), [
    "json_extract (fork)",
  ]);
  assert.deepEqual(forms("const q = onPostgres(db) ? 'a' : 'strftime(x)';"), ["strftime (fork)"]);
  assert.deepEqual(
    forms("function f() { if (onPostgres(db)) { return 1; } return 'json_each(x)'; }"),
    ["json_each (fork)"],
  );
  assert.deepEqual(forms("if (onPostgres(db)) { q = 'json_each(x)'; }"), ["json_each"]);
});

test("files are in their areas", () => {
  assert.equal(areaOf("packages/core/src/pipeline.ts"), "foundation");
  assert.equal(areaOf("packages/core/src/pipeline/outside.ts"), "foundation");
  assert.equal(areaOf("packages/core/src/records/common.ts"), "foundation");
  assert.equal(areaOf("packages/core/src/records/tags.ts"), "records");
  assert.equal(areaOf("packages/core/src/operations/staffing-pay.ts"), "staffing");
  assert.equal(areaOf("packages/core/src/orders/settings.ts"), "commerce");
  assert.equal(areaOf("packages/core/src/operations/index.ts"), "foundation");
  assert.equal(areaOf("apps/runner/src/executor/host.ts"), "apps/runner");
});

test("the repository is read, and reports every form by name", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const result = report(root);
  assert.deepEqual(Object.keys(result.byForm), FORMS);
  // Since the switch (stage 67 step 14) none is left, and `pnpm lint` runs it with --fail.
  assert.equal(result.left, 0, JSON.stringify(result.files));
});

test("Postgres's json_each, and a form a comment keeps, are not counted", () => {
  assert.deepEqual(forms(`const q = "SELECT j.value ->> 'a' FROM json_each(?) j";`), []);
  assert.deepEqual(forms('const q = "FROM json_each(r.tags) j";'), ["json_each"]);
  const kept = [
    "// postgres-forms: the Durable Object's own SQLite storage, not the database.",
    'sql.exec("INSERT OR IGNORE INTO notices (a) VALUES (?)", a);',
    "const v = JSON.parse(row.payload); // postgres-forms: not a column's value",
  ].join("\n");
  assert.deepEqual(forms(kept), []);
  assert.deepEqual(forms('sql.exec("INSERT OR IGNORE INTO notices (a) VALUES (?)", a);'), [
    "INSERT OR",
  ]);
});

const silent = (text) => silentFormsIn(text).map((f) => f.form);

test("the silent forms are found, and their right forms are not", () => {
  assert.deepEqual(silent("const q = `SELECT c.id AS courseId FROM t`;"), [
    "unquoted camelCase alias",
  ]);
  assert.deepEqual(silent('const q = `SELECT c.id AS "courseId", n AS lessons_done FROM t`;'), []);
  assert.deepEqual(silent("const q = \"WHERE t.title LIKE 'Follow%'\";"), ["LIKE without lower()"]);
  assert.deepEqual(silent('const q = "WHERE lower(t.title) LIKE lower(?)";'), []);
  assert.deepEqual(silent("const same = JSON.stringify(a) === JSON.stringify(b);"), [
    "JSON.stringify equality",
  ]);
  assert.deepEqual(silent("const same = sortedJson(a) === sortedJson(b);"), []);
  // A comment is not SQL.
  assert.deepEqual(silent("// SELECT x AS fooBar"), []);
});

test("the silent forms are reported apart, packs included, and never counted as left", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const result = silentReport(root);
  assert.deepEqual(Object.keys(result.byForm), SILENT_FORMS);
  assert.ok(result.files.every((f) => !f.file.includes(".test.")));
  assert.equal(
    result.count,
    result.files.reduce((n, f) => n + f.found.length, 0),
  );
});
