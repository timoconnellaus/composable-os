// Core's unit tests: the workerd suite on D1 (vitest.config.ts), then the files that run on
// Postgres so far (vitest.postgres.config.ts, stage 67 step 1). Arguments go to the first, so
// CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) splits it as before. The Postgres files are few
// (a shard split could leave a shard without one, and vitest fails a run that finds no file): they
// run whole, once, in the first shard or in an unsharded run, and only when no file was named.
// They need a Postgres: `node scripts/postgres.mjs` locally, the service container in CI.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const shard = args.map((arg) => /^--shard=(\d+)\/(\d+)$/.exec(arg)).find(Boolean);
const named = args.some((arg) => !arg.startsWith("-"));
const flags = args.filter((arg) => arg.startsWith("-") && !arg.startsWith("--shard="));

const runs = [
  ["vitest.config.ts", args],
  ...(!named && (!shard || shard[1] === "1") ? [["vitest.postgres.config.ts", flags]] : []),
];
for (const [config, runArgs] of runs) {
  const run = spawnSync("vitest", ["run", "-c", config, ...runArgs], { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
