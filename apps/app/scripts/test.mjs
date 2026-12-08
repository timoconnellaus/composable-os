// cos-app's unit tests: the workerd suite (vitest.config.ts), then the Node-side tooling's
// (vitest.node.config.ts), then the two-client suite (vitest.two-client.config.ts, stage 66 step
// 4). Arguments go to the first two, so CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) splits
// each and every file still runs exactly once. The two-client suite is a few files (step 4's
// entries, step 5's caches), which a shard split could leave some shard without (and vitest fails
// a run that finds no test file): it runs whole, once, in the first shard, or in an unsharded run.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const args = process.argv.slice(2);
const shard = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const unsharded = args.filter((arg) => !/^--shard=/.test(arg));

// Each two-client file runs in a vitest of its own: a second file in the same workerd worker
// crashes it (workerd's "WebSocket protocol error … Message is too large", then "Worker exited
// unexpectedly"; reproduced on main with `--maxWorkers=1`), so a file is never given a reused
// worker. A file named on the command line runs alone, as before.
const twoClientFiles = readdirSync(new URL("../test-two-clients/", import.meta.url))
  .filter((name) => name.endsWith(".test.ts"))
  .sort()
  .map((name) => `test-two-clients/${name}`);
const named = unsharded.filter((arg) => !arg.startsWith("-"));
const flags = unsharded.filter((arg) => arg.startsWith("-"));
const twoClientRuns = named.length
  ? [["vitest.two-client.config.ts", unsharded]]
  : twoClientFiles.map((file) => ["vitest.two-client.config.ts", [...flags, file]]);

// The files listed to run on Postgres (vitest.postgres.config.ts, stage 67 step 10), split by the
// same shard flag; left out when files are named. The two-client files listed to run on a fleet on
// Postgres (vitest.two-client.postgres.config.ts) run with the two-client suite, one file at a time
// in the run's own database. It needs a Postgres: `node scripts/postgres.mjs`
// locally, the service container in CI.
const runs = [
  ["vitest.config.ts", args],
  ...(named.length ? [] : [["vitest.postgres.config.ts", args]]),
  ["vitest.node.config.ts", args],
  ...(!shard || shard[1] === "1" ? twoClientRuns : []),
  ...(named.length || (shard && shard[1] !== "1")
    ? []
    : [["vitest.two-client.postgres.config.ts", flags]]),
];
for (const [config, runArgs] of runs) {
  const run = spawnSync("vitest", ["run", "-c", config, ...runArgs], { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
