// Issue #747: `pnpm lint` fails on a committed generated file a builder can make stale from
// another package (the expanded-objects snapshot, the API contract), and names the file and the
// command that fixes it. These run `node scripts/check-generated.mjs` against this checkout with
// one or both files made stale, and put every file back afterwards.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test as nodeTest } from "node:test";
import { fileURLToPath } from "node:url";

// CI's quick check skips the generated-files check, and the Postgres it needs, on a change that
// reaches neither core nor the products (COS_SKIP_GENERATED, .github/workflows/ci.yml); these runs
// of it are skipped with it.
const skipped = process.env.COS_SKIP_GENERATED === "1";
const test = (name, fn) =>
  nodeTest(
    name,
    skipped ? { skip: "COS_SKIP_GENERATED: the change reaches neither core nor the products" } : {},
    fn,
  );

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const script = join(root, "scripts", "check-generated.mjs");

const SNAPSHOT = "products/test/__snapshots__/expanded-objects.json";
const CONTRACT = "packages/core/api/v1/staff.json";
const SNAPSHOT_FIX = "pnpm --filter @composable-os/products exec vitest run -u";
const CONTRACT_FIX = "pnpm --filter @composable-os/core api-contract";

const originals = new Map(
  [SNAPSHOT, CONTRACT].map((file) => [file, readFileSync(join(root, file), "utf8")]),
);
function restore() {
  for (const [file, text] of originals) {
    if (readFileSync(join(root, file), "utf8") !== text) writeFileSync(join(root, file), text);
  }
}
after(restore);
process.on("exit", restore);

// A pack changed its objects (as s39-8's did) and the snapshot was not regenerated: the
// committed snapshot is missing one object the packs now declare.
function staleSnapshot() {
  const objects = JSON.parse(originals.get(SNAPSHOT));
  const keys = Object.keys(objects);
  assert.ok(keys.length > 10, "the snapshot holds the shipped packs' objects");
  delete objects[keys[keys.length - 1]];
  writeFileSync(join(root, SNAPSHOT), `${JSON.stringify(objects, null, 2)}\n`);
}

// An operation's description changed in code and the contract was not regenerated.
function staleContract() {
  const contract = JSON.parse(originals.get(CONTRACT));
  assert.ok(contract.operations?.length > 0, "the staff contract lists operations");
  contract.operations[0].description = `${contract.operations[0].description} Changed.`;
  writeFileSync(join(root, CONTRACT), `${JSON.stringify(contract, null, 2)}\n`);
}

function check() {
  assert.ok(existsSync(script), "scripts/check-generated.mjs exists");
  const run = spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  return { status: run.status, output: `${run.stdout}\n${run.stderr}` };
}

let snapshotOnly;
let both;

test("1. Given the repository's lint, when `pnpm lint` runs, then it runs scripts/check-generated.mjs", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.match(pkg.scripts.lint, /node scripts\/check-generated\.mjs/);
});

test("2. Given a pack change whose expanded-objects snapshot was not regenerated, when the check runs, then it fails", () => {
  staleSnapshot();
  try {
    snapshotOnly = check();
    snapshotOnly.after = readFileSync(join(root, SNAPSHOT), "utf8");
    snapshotOnly.stale = JSON.stringify(JSON.parse(snapshotOnly.after));
  } finally {
    restore();
  }
  assert.notEqual(snapshotOnly.status, 0, snapshotOnly.output);
});

test("3. Given that stale snapshot, when the check fails, then it names the snapshot file and its fix", () => {
  assert.ok(snapshotOnly, "example 2 ran the check");
  assert.ok(snapshotOnly.output.includes(SNAPSHOT), `names ${SNAPSHOT}:\n${snapshotOnly.output}`);
  assert.ok(snapshotOnly.output.includes(SNAPSHOT_FIX), `names ${SNAPSHOT_FIX}`);
});

test("4. Given only the snapshot is stale, when the check fails, then it does not send the builder to regenerate the API contract", () => {
  assert.ok(snapshotOnly, "example 2 ran the check");
  assert.ok(existsSync(script), "scripts/check-generated.mjs exists");
  assert.ok(!snapshotOnly.output.includes(CONTRACT_FIX), snapshotOnly.output);
});

test("5. Given a stale snapshot, when the check fails, then it leaves the file as it was (lint checks, it does not rewrite)", () => {
  assert.ok(snapshotOnly, "example 2 ran the check");
  assert.ok(existsSync(script), "scripts/check-generated.mjs exists");
  const objects = JSON.parse(originals.get(SNAPSHOT));
  delete objects[Object.keys(objects).at(-1)];
  assert.equal(snapshotOnly.stale, JSON.stringify(objects), "the stale snapshot was not rewritten");
});

test("6. Given an API change whose contract was not regenerated, as well as a stale snapshot, when the check runs, then it fails", () => {
  staleSnapshot();
  staleContract();
  try {
    both = check();
    both.contractAfter = readFileSync(join(root, CONTRACT), "utf8");
  } finally {
    restore();
  }
  assert.notEqual(both.status, 0, both.output);
});

test("7. Given the API contract is stale, when the check fails, then it names the contract's files and their fix", () => {
  assert.ok(both, "example 6 ran the check");
  assert.ok(
    both.output.includes("packages/core/api/v1"),
    `names packages/core/api/v1:\n${both.output}`,
  );
  assert.ok(both.output.includes(CONTRACT_FIX), `names ${CONTRACT_FIX}`);
});

test("8. Given both files are stale, when the check fails, then it names both fixes, not only the first it found", () => {
  assert.ok(both, "example 6 ran the check");
  assert.ok(both.output.includes(SNAPSHOT), `names ${SNAPSHOT}:\n${both.output}`);
  assert.ok(both.output.includes(SNAPSHOT_FIX), `names ${SNAPSHOT_FIX}`);
  assert.ok(both.output.includes(CONTRACT_FIX), `names ${CONTRACT_FIX}`);
  assert.notEqual(
    both.contractAfter,
    originals.get(CONTRACT),
    "the stale contract was not rewritten",
  );
});

test("9. Given a stale snapshot, when the builder runs the fix the check named, then the snapshot is the committed one again and the check passes", () => {
  assert.ok(existsSync(script), "scripts/check-generated.mjs exists");
  staleSnapshot();
  let fixed;
  try {
    const run = spawnSync(SNAPSHOT_FIX, {
      cwd: root,
      shell: true,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
    });
    fixed = readFileSync(join(root, SNAPSHOT), "utf8");
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  } finally {
    restore();
  }
  assert.equal(fixed, originals.get(SNAPSHOT), "the named fix regenerates the committed snapshot");
  const fresh = check();
  assert.equal(
    fresh.status,
    0,
    `with every generated file fresh the check passes:\n${fresh.output}`,
  );
});
