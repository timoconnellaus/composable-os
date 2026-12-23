// Issue #747: scripts/check-generated.mjs, run by `pnpm lint`, fails on a stale expanded-objects
// snapshot or API contract and names the file and its fix. These run it against copies in a
// temporary folder, so they never touch the committed files (other lint tests may read them).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import {
  CONTRACT_DIR,
  CONTRACT_FILES,
  CONTRACT_FIX,
  checkContract,
  checkSnapshot,
  computeContract,
  report,
  root,
  SNAPSHOT,
  SNAPSHOT_FIX,
} from "./check-generated.mjs";
import { scratchDir } from "./scratch-dir.mjs";

// CI's quick check skips the generated-files check, and the Postgres core's contract test needs,
// on a change that reaches neither core nor the products (COS_SKIP_GENERATED,
// .github/workflows/ci.yml, as scripts/i747.test.mjs): the tests that run those suites skip with it.
const skipped = process.env.COS_SKIP_GENERATED === "1";
const needsSuites = skipped
  ? { skip: "COS_SKIP_GENERATED: the change reaches neither core nor the products" }
  : {};

const work = scratchDir("check-generated-");
// Vitest makes a temp folder of its own, and leaves it when it is killed: it goes with this one.
process.env.TMPDIR = work;
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// A fresh snapshot copy: the named fix, run against the copy.
function freshSnapshot(name) {
  const file = join(work, name);
  copyFileSync(join(root, SNAPSHOT), file);
  execFileSync("pnpm", ["exec", "vitest", "run", "test/expanded-objects.test.ts", "-u"], {
    cwd: join(root, "products"),
    env: { ...process.env, EXPANDED_OBJECTS_SNAPSHOT: file },
    stdio: "ignore",
  });
  return file;
}

// What a pack change does to the snapshot: one object's field differs from the packs.
function staleSnapshot(name) {
  const file = freshSnapshot(name);
  const objects = JSON.parse(readFileSync(file, "utf8"));
  const first = Object.keys(objects)[0];
  objects[first] = { ...objects[first], label: "A label the pack does not declare" };
  writeFileSync(file, `${JSON.stringify(objects, null, 2)}\n`);
  return file;
}

let contract;
function contractDir(name, change) {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  for (const file of CONTRACT_FILES) {
    const value = structuredClone(contract[file]);
    if (change?.[file]) change[file](value);
    writeFileSync(join(dir, `${file}.json`), `${JSON.stringify(value, null, 2)}\n`);
  }
  return dir;
}

before(async () => {
  if (skipped) return;
  const computed = await computeContract();
  assert.equal(computed.error, undefined, computed.error);
  contract = computed.contract;
});

test("pnpm lint runs the check and its test", () => {
  assert.match(pkg.scripts.lint, /node scripts\/check-generated\.mjs( |&|$)/);
  assert.match(pkg.scripts.lint, /scripts\/check-generated\.test\.mjs/);
});

test(
  "a stale expanded-objects snapshot fails, names the file and its fix, and is not rewritten",
  needsSuites,
  async () => {
    const file = staleSnapshot("stale.json");
    const before = readFileSync(file, "utf8");
    const problems = await checkSnapshot({ snapshot: file });
    assert.equal(problems.length, 1);
    assert.equal(problems[0].file, file);
    assert.match(problems[0].what, /stale/);
    assert.equal(problems[0].fix, SNAPSHOT_FIX);
    assert.equal(readFileSync(file, "utf8"), before, "the check never updates the snapshot");
  },
);

test("a fresh expanded-objects snapshot passes", needsSuites, async () => {
  assert.deepEqual(await checkSnapshot({ snapshot: freshSnapshot("fresh.json") }), []);
});

test(
  "a stale API contract file fails, named with its fix, and is not rewritten",
  needsSuites,
  async () => {
    const dir = contractDir("stale-contract", {
      staff: (c) => {
        c.operations.pop();
      },
      roles: (c) => {
        c.roles[0].label = "A role no pack declares";
      },
    });
    const before = readFileSync(join(dir, "staff.json"), "utf8");
    const problems = await checkContract({ contractDir: dir, contract });
    assert.deepEqual(
      problems.map((p) => p.file),
      [join(dir, "staff.json"), join(dir, "roles.json")],
    );
    for (const p of problems) assert.equal(p.fix, CONTRACT_FIX);
    assert.equal(readFileSync(join(dir, "staff.json"), "utf8"), before);
  },
);

test("a missing API contract file fails too", needsSuites, async () => {
  const dir = contractDir("missing-contract");
  writeFileSync(join(dir, "practitioner.json"), "not json");
  const problems = await checkContract({ contractDir: dir, contract });
  assert.deepEqual(
    problems.map((p) => p.file),
    [join(dir, "practitioner.json")],
  );
});

test(
  "a fresh API contract passes, and the committed files are the registry's",
  needsSuites,
  async () => {
    assert.deepEqual(
      await checkContract({ contractDir: contractDir("fresh-contract"), contract }),
      [],
    );
    assert.deepEqual(CONTRACT_FILES.length, 5);
    assert.equal(CONTRACT_DIR, "packages/core/api/v1");
  },
);

test("the report names each stale file and the command that fixes it", () => {
  const text = report([
    { file: SNAPSHOT, what: "is stale", fix: SNAPSHOT_FIX },
    { file: `${CONTRACT_DIR}/staff.json`, what: "is stale", fix: CONTRACT_FIX },
  ]);
  assert.match(text, /products\/test\/__snapshots__\/expanded-objects\.json is stale/);
  assert.match(text, /Fix: pnpm --filter @composable-os\/products exec vitest run -u/);
  assert.match(text, /packages\/core\/api\/v1\/staff\.json is stale/);
  assert.match(text, /Fix: pnpm --filter @composable-os\/core api-contract/);
  assert.doesNotMatch(report([]), /stale/);
});
