import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { allowed, check, namesIn } from "./check-d1-names.mjs";

test("D1, its types, commands and API path, and SQLite's catalogue are found", () => {
  for (const line of [
    "// the D1 database",
    "const db: D1Database = env.DB;",
    "wrangler d1 migrations apply DB",
    "fetch(`/accounts/abc/d1/database`)",
    '{ type: "d1", name: "cos" }',
    'db.exec("SELECT name FROM sqlite_master")',
  ]) {
    assert.equal(namesIn(line).length, 1, line);
  }
});

test("a decision's code, and a line a comment keeps, are not", () => {
  for (const line of [
    "(D1)",
    "decisions (D1, D2 and D4)",
    "decisions (D1 to D3) hold",
    '"D1: the first"',
    "it is (C2; D1)",
  ]) {
    assert.deepEqual(namesIn(line), [], line);
  }
  const kept = [
    "// d1-names: the Durable Object's own SQLite storage.",
    'sql.exec("SELECT 1 FROM sqlite_master")',
  ];
  assert.deepEqual(namesIn(kept.join("\n")), []);
  assert.deepEqual(
    namesIn('sql.exec("SELECT 1 FROM sqlite_master") // d1-names: its own storage'),
    [],
  );
});

test("the docs and the records are kept, code is read", () => {
  assert.ok(allowed("docs/adr/0001-x.md"));
  assert.ok(allowed("apps/marketing/wrangler.jsonc"));
  assert.ok(allowed("packages/db/README.md"));
  assert.ok(allowed("apps/app/worker-configuration.d.ts"));
  assert.ok(!allowed("packages/core/src/index.ts"));
  assert.ok(!allowed("scripts/deploy.mjs"));
});

test("the repository names no D1 outside them", () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(check(root), []);
});
