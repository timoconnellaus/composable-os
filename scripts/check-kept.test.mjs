import assert from "node:assert/strict";
import { test } from "node:test";
import { raised, takenBack } from "./check-kept.mjs";

test("a deleted decision record and a changed migration are refused", () => {
  const migration = "packages/db/postgres/migrations/2000_a.sql";
  assert.equal(takenBack([["D", "docs/adr/0001-x.md"]]).length, 1);
  assert.equal(takenBack([["M", migration]]).length, 1);
  assert.equal(takenBack([["D", migration]]).length, 1);
  assert.equal(
    takenBack([["R100", migration, "packages/db/postgres/migrations/2001_a.sql"]]).length,
    1,
  );
});

test("a new record, a new migration, an amended and a renamed record pass", () => {
  assert.deepEqual(
    takenBack([
      ["A", "docs/adr/0002-y.md"],
      ["M", "docs/adr/0001-x.md"],
      ["D", "docs/adr/0003-x.md"],
      ["A", "docs/adr/0003-z.md"],
      // Two took one number: one of them takes a free one.
      ["D", "docs/adr/0004-same-name.md"],
      ["A", "docs/adr/0005-same-name.md"],
      ["A", "packages/db/postgres/migrations/2001_b.sql"],
      ["M", "packages/db/postgres/README.md"],
    ]),
    [],
  );
});

test("a count may fall, or move with a file, and never rise", () => {
  const path = "scripts/rules/words.left.json";
  assert.equal(raised(path, '{"a.ts":2}', '{"b.ts":2}'), null);
  assert.equal(raised(path, '{"a.ts":2}', '{"a.ts":1}'), null);
  // A rule with no file of counts allows none, until the rule itself changes.
  assert.match(raised(path, null, '{"a.ts":1}'), /allows 1 where main allows 0/);
  assert.equal(raised(path, '{"a.ts":2}', null), null);
  assert.equal(raised("scripts/new-check-baseline.json", null, '{"a.ts":1}'), null);
  assert.match(raised(path, '{"a.ts":2}', '{"a.ts":2,"b.ts":1}'), /allows 3 where main allows 2/);
  const wider = ["scripts/rules/words.mjs", path];
  assert.equal(raised(path, '{"a.ts":2}', '{"a.ts":3}', wider), null);
  assert.equal(raised(path, null, '{"a.ts":1}', wider), null);
});
