// cos-runner's unit tests: the bundle, then the main workerd suite (vitest.config.ts), the
// products suite (vitest.products.config.ts), the two-client suite (vitest.two-client.config.ts)
// and the bundle budget. Unsharded, all of them, in that order.
//
// With CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) the main suite is split by file across the
// n shards, and the two other suites, each a few files that a file split could leave some shard
// without (vitest fails a run that finds no test file), run whole in the last shards: the products
// suite in shard n-1, the two-client suite and the budget in shard n. Every file still runs once.
// On Namespace's 8 vCPU (Dec 2026) the main suite took ~325 s, products ~142 s, two-client ~92 s.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const m = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const [i, n] = m ? [Number(m[1]), Number(m[2])] : [1, 1];
const rest = args.filter((arg) => !/^--shard=/.test(arg));

/** The suites after the main one, and the shard each runs in: the last ones. */
const extras = [
  [["vitest", "run", "--config", "vitest.products.config.ts", ...rest]],
  [
    ["vitest", "run", "--config", "vitest.two-client.config.ts", ...rest],
    // The two-client files listed to run on a fleet on Postgres (stage 67 step 10).
    ["vitest", "run", "--config", "vitest.two-client.postgres.config.ts", ...rest],
    ["node", "scripts/bundle-budget.mjs"],
  ],
];
const shardOf = (j) => ((((j + n - extras.length) % n) + n) % n) + 1;

// The files listed to run on Postgres (vitest.postgres.config.ts, stage 67 step 10), split by the
// same shard flag as the main suite; left out when files are named. It needs a Postgres:
// `node scripts/postgres.mjs` locally, the service container in CI.
const named = rest.some((arg) => !arg.startsWith("-"));
const runs = [
  ["node", "scripts/bundle.mjs"],
  ["vitest", "run", ...args],
  ...(named ? [] : [["vitest", "run", "--config", "vitest.postgres.config.ts", ...args]]),
  ...extras.flatMap((cmds, j) => (shardOf(j) === i ? cmds : [])),
];
for (const [cmd, ...cmdArgs] of runs) {
  const run = spawnSync(cmd, cmdArgs, { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
