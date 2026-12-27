// cos-runner's unit tests: the bundle, then the Node suite (vitest.node.config.ts, stage 68 step 11;
// every file of test/ since stage 73 step 9), the
// products suite (vitest.products.config.ts) and the two-client suite (vitest.two-client.config.ts;
// the Workers bundle budget went with the lazy main module, stage 68 step 7). Unsharded, all of them, in that order. Every suite runs on Postgres
// (stage 67): `node scripts/postgres.mjs` locally, the service container in CI.
//
// With CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) the products suite has the last shard, n, to
// itself: one of its files, the gym's setup and demo, takes longer than any other shard. The Node
// suite is split by file across the shards before it, and the two-client suite, a few files, runs
// whole after its part in shard n-1. Every file still runs once.
// n is three on Namespace and five on GitHub's runners, where the tests take longer
// (scripts/ci-unit-shards.mjs, RUNNER_SHARDS).
//
// The packs that may run in the host process (in-host-packs.mjs, ADR 2600) have their own files,
// test/<pack>*.test.ts, run a second time there, in shard 1: the first time was in the sandbox.
import { spawnSync } from "node:child_process";
import { IN_HOST_PACKS } from "./in-host-packs.mjs";

const args = process.argv.slice(2);
const m = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const [i, n] = m ? [Number(m[1]), Number(m[2])] : [1, 1];
const rest = args.filter((arg) => !/^--shard=/.test(arg));

/** How many shards the main suite is split across: all but the products' own. */
const main = Math.max(1, n - 1);
const split = m ? [`--shard=${i}/${main}`] : [];

/** The packs' own files, run in the host process. */
const inHost = [
  "vitest",
  ["run", "--config", "vitest.node.config.ts", ...IN_HOST_PACKS.map((id) => `test/${id}`), ...rest],
  { COS_TEST_IN_HOST_PACKS: IN_HOST_PACKS.join(",") },
];

const runs = [
  ["node", ["scripts/bundle.mjs"]],
  ...(i <= main
    ? [["vitest", ["run", "--config", "vitest.node.config.ts", ...split, ...rest]]]
    : []),
  ...(i === 1 && IN_HOST_PACKS.length ? [inHost] : []),
  ...(i === main ? [["vitest", ["run", "--config", "vitest.two-client.config.ts", ...rest]]] : []),
  ...(i === n ? [["vitest", ["run", "--config", "vitest.products.config.ts", ...rest]]] : []),
];
for (const [cmd, cmdArgs, extra] of runs) {
  const run = spawnSync(cmd, cmdArgs, { stdio: "inherit", env: { ...process.env, ...extra } });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
