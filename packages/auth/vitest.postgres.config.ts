// Sign-in on Postgres (stage 67 step 10): inside workerd, as the host runs it, reaching the local
// Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive binding's
// local connection string. Each test file builds a schema of its own from the baseline and drops it.

import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { postgresUrl } from "../db/testing/postgres-url.ts";
import { productsAlias } from "../product/src/node.ts";

export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: {
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
      },
    }),
  ],
  // As the D1 run (defineWorkersTestConfig): the catalogue a build is for.
  resolve: { alias: productsAlias() },
  test: {
    include: ["test-postgres/**/*.test.ts"],
    // One file at a time: building the baseline holds many locks (packages/db's Postgres run).
    fileParallelism: false,
    globalSetup: ["../db/testing/postgres-global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
