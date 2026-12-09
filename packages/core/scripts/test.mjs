// Core's unit tests (vitest.config.ts): the workerd suite on Postgres (stage 67). Arguments go to
// vitest: CI's `--shard=i/n` (scripts/ci-unit-shards.mjs) splits it. It needs a Postgres:
// `node scripts/postgres.mjs` locally, the service container in CI.
import { spawnSync } from "node:child_process";

const run = spawnSync("vitest", ["run", ...process.argv.slice(2)], { stdio: "inherit" });
if (run.error) throw run.error;
process.exit(run.status ?? 1);
