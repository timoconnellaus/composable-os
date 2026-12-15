// cos-app's unit tests: the Node suite (vitest.node.config.ts, stage 68 step 11), then the files
// still on the Workers pool (vitest.config.ts, test/on-workers.ts), then the two-client suite (vitest.two-client.config.ts, stage 66 step
// 4). Arguments go to the first two, so CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) splits
// each and every file still runs exactly once. The two-client suite is a few files, one at a time
// in the run's own database, which a shard split could leave some shard without: it runs whole,
// once, in the first shard, or in an unsharded run, and not when files are named.
// Every suite runs on Postgres (stage 67): `node scripts/postgres.mjs` locally, the service
// container in CI.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const shard = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const unsharded = args.filter((arg) => !/^--shard=/.test(arg));
const named = unsharded.filter((arg) => !arg.startsWith("-"));
const flags = unsharded.filter((arg) => arg.startsWith("-"));

const runs = [
  ["vitest.node.config.ts", args],
  ["vitest.config.ts", args],
  ...(named.length || (shard && shard[1] !== "1") ? [] : [["vitest.two-client.config.ts", flags]]),
];
for (const [config, runArgs] of runs) {
  const run = spawnSync("vitest", ["run", "-c", config, ...runArgs], { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
