// The one file of the database package's tests still in workerd (stage 68 step 2): the wrappers of
// the Workers' shared bindings (test/client-bindings.test.ts), on real local Durable Objects (the
// key-value wrapper went with OAUTH_KV in step 4, the bucket's to S3 in Node in step 9:
// test/client-files.test.ts). Stage 68 step 8 deletes the queue, Workflow and object wrappers;
// this config goes with them. The rest run in Node (vitest.config.ts).
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { postgresUrl } from "./testing/postgres-url.ts";
import { addProbeObjects, POSTGRES_GLOBAL_SETUP, TEST_PROPS_KEY } from "./testing/vitest.ts";
import { WORKERS_FILES } from "./vitest.config.ts";

export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: addProbeObjects({
        compatibilityDate: "2026-10-01",
        compatibilityFlags: ["nodejs_compat"],
        hyperdrives: { HYPERDRIVE: postgresUrl() },
        bindings: {
          // The host's props key, for the many-client fixtures' own `env` (client-proofs.ts).
          TEST_PROPS_KEY,
        },
      }),
    }),
  ],
  test: {
    include: WORKERS_FILES,
    globalSetup: [POSTGRES_GLOBAL_SETUP],
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
