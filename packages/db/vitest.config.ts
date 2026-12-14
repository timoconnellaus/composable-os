// The database package's tests, in Node (stage 68 step 2, ADR 1310 decision 25), reaching the local
// Postgres (node scripts/postgres.mjs, or CI's service container). A test file's environment is
// testing/env.ts. One file, test/client-bindings.test.ts, tests the Workers bindings' wrappers and
// runs on the Workers pool (vitest.workers.config.ts) until stage 68 steps 8 and 9 delete them.
import { defineNodeTestConfig } from "@composable-os/config/vitest";
import { POSTGRES_GLOBAL_SETUP, TEST_PROPS_KEY } from "./testing/vitest.ts";
import { workerEnvNames } from "./testing/worker-env-names.ts";

/** The files on the Workers pool (vitest.workers.config.ts). */
export const WORKERS_FILES = ["test/client-bindings.test.ts"];

export default defineNodeTestConfig({
  include: ["test/**/*.test.ts"],
  globalSetup: [POSTGRES_GLOBAL_SETUP],
  bindings: {
    // Every name the app and the runner declare or read (test/client-env-names.test.ts).
    WORKER_ENV_NAMES: workerEnvNames(),
    // The host's props key, for the many-client fixtures' own `env` (client-proofs.ts).
    TEST_PROPS_KEY,
  },
  test: {
    exclude: ["**/node_modules/**", ...WORKERS_FILES],
    // One file at a time: a file that applies the whole baseline holds a lock on every table,
    // index, view and function of it until its batch commits, and three at once run Postgres out of
    // its lock table (53200; max_locks_per_transaction is 64 on CI's service container).
    fileParallelism: false,
  },
});
