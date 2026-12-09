// Auth's tests (stage 67: Postgres the only database): inside workerd, as the host runs it, reaching
// the local Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive
// binding's local connection string; each test file's own schema is `env.DB`
// (@composable-os/db/testing/postgres-suite).
import { fileURLToPath } from "node:url";
import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { postgresSuite } from "@composable-os/db/testing/postgres-suite";
import { postgresSetupFiles, withPostgres } from "@composable-os/db/testing/vitest";

export default postgresSuite(
  defineWorkersTestConfig({
    include: ["test/**/*.test.ts", "test-postgres/**/*.test.ts"],
    workers: async () => ({
      miniflare: withPostgres({
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
      }),
    }),
    setupFiles: postgresSetupFiles([]),
  }),
  { root: fileURLToPath(new URL(".", import.meta.url)) },
);
