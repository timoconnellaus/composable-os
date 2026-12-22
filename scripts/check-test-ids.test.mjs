// scripts/check-test-ids.mjs: a new data-testid is refused (ADR 1331); the ones in the baseline,
// or fewer, pass.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { counts, countTestIds, problems } from "./check-test-ids.mjs";

/** A repository with these files. */
function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "test-ids-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("counts each data-testid a file writes", () => {
  assert.equal(countTestIds(`<a data-testid="x" /><b data-testid={id} />`), 2);
  assert.equal(countTestIds(`<a data-cos="field:bookings.series.staffMember" />`), 0);
});

test("reads source files only, not node_modules, builds or dot folders", () => {
  const root = fixture({
    "apps/app/src/a.tsx": `<a data-testid="a" />`,
    "apps/app/e2e/a.spec.ts": `page.locator('[data-testid="a"]')`,
    "apps/app/README.md": "data-testid",
    "node_modules/x/index.js": `"data-testid"`,
    "apps/app/dist/a.js": `"data-testid"`,
    ".kim/mockups/a.tsx": `<a data-testid="a" />`,
  });
  assert.deepEqual(counts(root), { "apps/app/e2e/a.spec.ts": 1, "apps/app/src/a.tsx": 1 });
});

test("refuses a file with more than its baseline, a new file with any, and points at ADR 1331", () => {
  const refused = problems({ "a.tsx": 3, "b.tsx": 1, "c.tsx": 2 }, { "a.tsx": 2, "c.tsx": 2 });
  assert.equal(refused.length, 2);
  assert.match(refused[0], /^a\.tsx: 3 data-testid, 2 allowed; .*data-cos.*ADR 1331$/);
  assert.match(refused[1], /^b\.tsx: 1 data-testid, 0 allowed/);
});

test("passes the baseline's count, or fewer, or none", () => {
  assert.deepEqual(
    problems({ "a.tsx": 2, "b.tsx": 1 }, { "a.tsx": 2, "b.tsx": 4, "c.tsx": 1 }),
    [],
  );
});
