// The Postgres handle's tests (stage 67 step 1): inside workerd, as the host's code runs, reaching
// the local Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive
// binding's local connection string, as the Workers will reach Neon through Hyperdrive.
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { postgresUrl } from "./testing/postgres-url.ts";

export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: {
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
        // The SQLite side the baseline is compared with (test-postgres/seeds.test.ts): D1, migrated
        // from the migration files by the runner, until the switch (step 14).
        d1Databases: ["DB"],
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations(
            fileURLToPath(new URL("./migrations", import.meta.url)),
          ),
        },
      },
    }),
  ],
  test: {
    include: ["test-postgres/**/*.test.ts"],
    // One file at a time: a file that applies the whole baseline holds a lock on every table, index,
    // view and function of it until its batch commits, and three at once run Postgres out of its
    // lock table (53200; max_locks_per_transaction is 64 on CI's service container).
    fileParallelism: false,
    globalSetup: ["./testing/postgres-global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
