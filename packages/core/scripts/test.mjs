// Core's unit tests: the workerd suite on D1 (vitest.config.ts), then the files that run on
// Postgres so far (vitest.postgres.config.ts, stage 67; the lists in test/postgres/areas/).
// Arguments go to the first; CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) splits both runs the
// same way, so every core shard runs its share of the Postgres files (a shard may hold none of
// them: the Postgres config passes with no file). The Postgres run is left out when files are
// named. It needs a Postgres: `node scripts/postgres.mjs` locally, the service container in CI.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const named = args.some((arg) => !arg.startsWith("-"));
const flags = args.filter((arg) => arg.startsWith("-"));

const runs = [
  ["vitest.config.ts", args],
  ...(!named ? [["vitest.postgres.config.ts", flags]] : []),
];
for (const [config, runArgs] of runs) {
  const run = spawnSync("vitest", ["run", "-c", config, ...runArgs], { stdio: "inherit" });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
