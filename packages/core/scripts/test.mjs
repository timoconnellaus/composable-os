// Core's unit tests: the workerd suite on D1 (vitest.config.ts), then the files that run on
// Postgres so far (vitest.postgres.config.ts, stage 67; the lists in test/postgres/areas/).
// `--db=d1` or `--db=postgres` runs one of them alone: CI runs each in shards of its own
// (scripts/ci-unit-shards.mjs: core's D1 thirds and its Postgres shards), and `--shard=i/n` splits
// the run it is given. Other arguments go to the D1 run; the Postgres run takes only the flags (a
// shard may hold none of its files: the Postgres config passes with no file), and is left out when
// files are named. It needs a Postgres: `node scripts/postgres.mjs` locally, the service container
// in CI.
import { spawnSync } from "node:child_process";

const given = process.argv.slice(2);
const db = given.find((arg) => arg.startsWith("--db="))?.slice("--db=".length);
if (db !== undefined && db !== "d1" && db !== "postgres") {
  console.error(`--db is d1 or postgres, not ${db}`);
  process.exit(2);
}
const args = given.filter((arg) => !arg.startsWith("--db="));
const named = args.some((arg) => !arg.startsWith("-"));
const flags = args.filter((arg) => arg.startsWith("-"));

const runs = [
  ...(db !== "postgres" ? [["vitest.config.ts", args]] : []),
  ...(db !== "d1" && !named ? [["vitest.postgres.config.ts", flags]] : []),
];
for (const [config, runArgs] of runs) {
  const run = spawnSync("vitest", ["run", "-c", config, ...runArgs], { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
