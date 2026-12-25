// cos-runner's unit tests: the bundle, then the Node suite (vitest.node.config.ts, stage 68 step 11;
// every file of test/ since stage 73 step 9), the
// products suite (vitest.products.config.ts) and the two-client suite (vitest.two-client.config.ts;
// the Workers bundle budget went with the lazy main module, stage 68 step 7). Unsharded, all of them, in that order. Every suite runs on Postgres
// (stage 67): `node scripts/postgres.mjs` locally, the service container in CI.
//
// With CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) the Node suite is split by file across the
// n shards, and the two other suites, each a few files that a file split could leave some shard
// without (vitest fails a run that finds no test file), run whole in the last shards: the products
// suite in shard n-1, the two-client suite in shard n. Every file still runs once.
// On Namespace's 8 vCPU (Dec 2026) the main suite took ~325 s, products ~142 s, two-client ~92 s.
// n is three on Namespace and five on GitHub's runners, where the tests take about three times as
// long (scripts/ci-unit-shards.mjs, RUNNER_SHARDS).
//
// The packs that may run in the host process (in-host-packs.mjs, ADR 2600) have their own files,
// test/<pack>*.test.ts, run a second time there, in shard 1: the first time was in the sandbox.
import { spawnSync } from "node:child_process";
import { IN_HOST_PACKS } from "./in-host-packs.mjs";

const args = process.argv.slice(2);
const m = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const [i, n] = m ? [Number(m[1]), Number(m[2])] : [1, 1];
const rest = args.filter((arg) => !/^--shard=/.test(arg));

/** The suites after the main one, and the shard each runs in: the last ones. */
const extras = [
  [["vitest", ["run", "--config", "vitest.products.config.ts", ...rest]]],
  [["vitest", ["run", "--config", "vitest.two-client.config.ts", ...rest]]],
];
const shardOf = (j) => ((((j + n - extras.length) % n) + n) % n) + 1;

/** The packs' own files, run in the host process. */
const inHost = [
  "vitest",
  ["run", "--config", "vitest.node.config.ts", ...IN_HOST_PACKS.map((id) => `test/${id}`), ...rest],
  { COS_TEST_IN_HOST_PACKS: IN_HOST_PACKS.join(",") },
];

const runs = [
  ["node", ["scripts/bundle.mjs"]],
  ["vitest", ["run", "--config", "vitest.node.config.ts", ...args]],
  ...(i === 1 && IN_HOST_PACKS.length ? [inHost] : []),
  ...extras.flatMap((cmds, j) => (shardOf(j) === i ? cmds : [])),
];
for (const [cmd, cmdArgs, extra] of runs) {
  const run = spawnSync(cmd, cmdArgs, { stdio: "inherit", env: { ...process.env, ...extra } });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
