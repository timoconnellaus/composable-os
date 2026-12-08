// The Postgres handle's tests (stage 67 step 1): inside workerd, as the host's code runs, reaching
// the local Postgres (node scripts/postgres.mjs, or CI's service container) through a Hyperdrive
// binding's local connection string, as the Workers will reach Neon through Hyperdrive.
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { postgresUrl } from "./testing/postgres-url.ts";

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
  test: {
    include: ["test-postgres/**/*.test.ts"],
    globalSetup: ["./testing/postgres-global-setup.ts"],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
