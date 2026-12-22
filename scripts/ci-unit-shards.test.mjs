import assert from "node:assert/strict";
import { test } from "node:test";
import {
  affectedTestPackages,
  changedMatrix,
  coverageProblems,
  limitShard,
  lookOnly,
  matrix,
  restShard,
  rootInputs,
  runnerShards,
  SHARDS,
  turboArgs,
} from "./ci-unit-shards.mjs";

const core = (i, n) => ({ name: `core ${i}/${n}`, group: "core", args: [`--shard=${i}/${n}`] });

test("the last shard excludes every package the others name", () => {
  const rest = restShard([{ filter: ["a"] }, { filter: ["a"] }, { filter: ["./packages/b-*"] }]);
  assert.deepEqual(rest.filter, ["!a", "!./packages/b-*"]);
  assert.equal(SHARDS.at(-1).name, "the rest");
});

test("a shard's arguments go to the test script, after turbo's", () => {
  assert.deepEqual(turboArgs({ filter: ["x"], args: ["--shard=1/2"] }), [
    "exec",
    "turbo",
    "run",
    "test",
    "--only",
    "--filter=x",
    "--",
    "--shard=1/2",
  ]);
  assert.deepEqual(turboArgs({ filter: ["!x"], concurrency: 2 }, { dry: true }).slice(5), [
    "--filter=!x",
    "--concurrency=2",
    "--dry=json",
  ]);
});

test("a layout where every package runs once has no problems", () => {
  const runs = [
    { shard: core(1, 2), packages: ["core"] },
    { shard: core(2, 2), packages: ["core"] },
    { shard: { name: "rest" }, packages: ["a", "b"] },
  ];
  assert.deepEqual(coverageProblems(["a", "b", "core"], runs), []);
});

test("a package in no shard fails", () => {
  const runs = [{ shard: { name: "rest" }, packages: ["a"] }];
  assert.deepEqual(coverageProblems(["a", "new"], runs), [
    "new has a test script but is in no shard",
  ]);
});

test("a package in two shards fails", () => {
  const runs = [
    { shard: { name: "one" }, packages: ["a"] },
    { shard: { name: "two" }, packages: ["a", "b"] },
  ];
  assert.match(coverageProblems(["a", "b"], runs).join(), /a is in more than one shard/);
});

test("core runs in shards of its own, 1/n to n/n", () => {
  const cores = SHARDS.filter((s) => s.group === "core");
  assert.ok(cores.length > 1);
  assert.deepEqual(
    cores.map((s) => s.name),
    cores.map((_, i) => `core ${i + 1}/${cores.length}`),
  );
});

test("a split package must have every part, 1/n to n/n", () => {
  const missing = [
    { shard: core(1, 3), packages: ["core"] },
    { shard: core(2, 3), packages: ["core"] },
  ];
  assert.match(coverageProblems(["core"], missing).join(), /not --shard=1\/2 to 2\/2/);
});

test("a shard that runs nothing fails", () => {
  const runs = [
    { shard: { name: "rest" }, packages: ["a"] },
    { shard: { name: "empty" }, packages: [] },
  ];
  assert.deepEqual(coverageProblems(["a"], runs), ['shard "empty" runs no tests']);
});

test("the matrix names every shard once and marks the critical ones", () => {
  assert.deepEqual(matrix([{ name: "a", critical: true }, { name: "b" }]), {
    include: [
      { shard: "a", critical: true },
      { shard: "b", critical: false },
    ],
  });
  assert.equal(matrix().include.length, SHARDS.length);
});

const turboJson = {
  tasks: {
    test: { dependsOn: ["^typecheck"] },
    "core#test": {
      inputs: ["$TURBO_DEFAULT$", "$TURBO_ROOT$/packs/**", "!$TURBO_ROOT$/packs/*/node_modules/**"],
    },
    "db#test": { inputs: ["$TURBO_ROOT$/apps/app/deploy-inputs.json", "$TURBO_ROOT$/scripts/**"] },
  },
};
const packages = ["packages/core", "packages/db", "packs/deals", "apps/app"];

test("turbo.json's root inputs say which packages read files outside themselves", () => {
  const inputs = new Map(rootInputs(turboJson));
  assert.deepEqual([...inputs.keys()], ["core", "db"]);
  assert.equal(inputs.get("core")("packs/deals/index.ts"), true);
  assert.equal(inputs.get("db")("apps/app/deploy-inputs.json"), true);
  assert.equal(inputs.get("db")("apps/app/src/x.ts"), false);
  assert.equal(inputs.get("db")("scripts/deploy.mjs"), true);
});

test("a change reaches turbo's affected packages and the packages whose inputs name it", () => {
  const reached = affectedTestPackages({
    files: ["packs/deals/index.ts", "docs/adr/1.md"],
    packages,
    affected: ["deals", "app"],
    turbo: turboJson,
  });
  assert.deepEqual(reached, ["app", "core", "deals"]);
});

test("a script test or the root package.json runs only a package whose inputs name it", () => {
  const reached = affectedTestPackages({
    files: ["package.json", "scripts/i1.test.mjs", ".claude/settings.json"],
    packages,
    affected: [],
    turbo: turboJson,
  });
  // db's test reads scripts/**; nothing else does.
  assert.deepEqual(reached, ["db"]);
});

test("a change outside every package, or an unknown diff, runs every shard", () => {
  for (const files of [
    ["pnpm-lock.yaml"],
    ["templates/client/README.txt"],
    [".github/workflows/ci.yml"],
    [],
    null,
  ]) {
    assert.equal(affectedTestPackages({ files, packages, affected: [], turbo: turboJson }), null);
  }
});

test("the changed matrix keeps the shards a change reaches, each cut to its packages", () => {
  const shards = [{ name: "core 1/2", critical: true }, { name: "core 2/2" }, { name: "rest" }];
  const tested = new Map([
    ["core 1/2", ["core"]],
    ["core 2/2", ["core"]],
    ["rest", ["a", "b", "c"]],
  ]);
  assert.deepEqual(changedMatrix(shards, tested, ["a", "c"]), {
    include: [{ shard: "rest", critical: false, only: "a,c" }],
  });
  assert.equal(changedMatrix(shards, tested, ["core"]).include.length, 2);
  assert.deepEqual(changedMatrix(shards, tested, []), { include: [] });
  assert.deepEqual(changedMatrix(shards, tested, null), matrix(shards));
});

test("a shard limited to some packages filters on them, and keeps its after-step only for its package", () => {
  const shard = {
    name: "g",
    filter: ["./packages/g-*"],
    concurrency: 2,
    after: ["--filter", "g-ms", "test:timing"],
  };
  assert.deepEqual(limitShard(shard, ["g-a"]), { ...shard, filter: ["g-a"], after: undefined });
  assert.deepEqual(limitShard(shard, ["g-ms"]).after, shard.after);
  assert.equal(limitShard(shard, []), shard);
});

test("design files and the skills run nothing", () => {
  const reached = affectedTestPackages({
    files: ["design/apps/gym.figcraft", "design/apps/trade/x.png", "skills/product-gym/SKILL.md"],
    packages,
    affected: [],
    turbo: turboJson,
  });
  assert.deepEqual(reached, []);
});

test("a look-only change runs the packages it touches, not their dependents or core", () => {
  const names = { blocks: "blocks", "apps/app": "app", "packs/deals": "deals" };
  const reached = affectedTestPackages({
    files: ["blocks/ui-x/x.tsx", "apps/app/src/styles.css", "docs/adr/1.md"],
    packages: [...packages, "blocks", "apps/app"],
    affected: ["blocks", "app", "deals", "core"],
    turbo: turboJson,
    names,
  });
  assert.deepEqual(reached, ["app", "blocks"]);
});

test("a component with rules in it, or a server function, is not look-only", () => {
  assert.equal(lookOnly("blocks/ui-x/x.tsx"), true);
  assert.equal(lookOnly("apps/docs/public/screens/x.json"), true);
  assert.equal(lookOnly("apps/app/src/routes/x.tsx"), true);
  assert.equal(lookOnly("apps/app/src/server/x.tsx"), false);
  assert.equal(lookOnly("apps/app/src/x.public.tsx"), false);
  assert.equal(lookOnly("packages/core/src/x.tsx"), false);
  assert.equal(lookOnly("packs/deals/index.ts"), false);
  assert.equal(lookOnly("apps/app/e2e/automations.spec.ts"), true);
  assert.equal(lookOnly("packages/core/test/x.test.ts"), true);
  // One logic file makes the whole change an ordinary one.
  const reached = affectedTestPackages({
    files: ["blocks/ui-x/x.tsx", "packs/deals/index.ts"],
    packages: [...packages, "blocks"],
    affected: ["blocks", "deals", "app"],
    turbo: turboJson,
    names: { blocks: "blocks" },
  });
  assert.ok(reached.includes("core"));
});

test("the runner is split in three unless CI asks for a whole number from 3 to 12", () => {
  assert.equal(runnerShards(undefined), 3);
  assert.equal(runnerShards(""), 3);
  assert.equal(runnerShards("5"), 5);
  for (const wrong of ["2", "13", "4.5", "many"]) assert.equal(runnerShards(wrong), 3);
});
