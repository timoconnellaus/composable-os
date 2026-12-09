// The database package's tests, in workerd as the host's code runs, reaching the local Postgres
// (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive binding's local
// connection string, as the Workers reach their database through Hyperdrive (stage 67).
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { postgresUrl } from "./testing/postgres-url.ts";
import { addProbeObjects, POSTGRES_GLOBAL_SETUP, TEST_PROPS_KEY } from "./testing/vitest.ts";
import { workerEnvNames } from "./testing/worker-env-names.ts";

export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: addProbeObjects({
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
        // The shared bindings a many-client host keeps apart (test/client-bindings.test.ts).
        // EXPORTS: the operator's Worker's kept exports (test/operator.test.ts).
        r2Buckets: ["BLOBS", "EXPORTS"],
        kvNamespaces: ["OAUTH_KV"],
        bindings: {
          // Every name the app and the runner declare or read (test/client-env-names.test.ts).
          WORKER_ENV_NAMES: workerEnvNames(),
          // The host's props key, for the many-client fixtures' own `env` (client-proofs.ts).
          TEST_PROPS_KEY,
        },
      }),
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
    // One file at a time: a file that applies the whole baseline holds a lock on every table, index,
    // view and function of it until its batch commits, and three at once run Postgres out of its
    // lock table (53200; max_locks_per_transaction is 64 on CI's service container).
    fileParallelism: false,
    globalSetup: [POSTGRES_GLOBAL_SETUP],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
