import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { postgresSetupFiles, withPostgres } from "@composable-os/db/testing/vitest";

/**
 * cos-runner's suite: `include` its test files, with `setupFiles` after the one giving each test
 * file its own schema on Postgres. Its own
 * files (vitest.config.ts) and the products' scenarios and product tests (vitest.products.config.ts)
 * run on the same host, in separate runs.
 */
export const runnerTestConfig = (
  include: string[],
  setupFiles: string[] = [],
  catalogue?: string,
) =>
  defineWorkersTestConfig({
    include,
    catalogue,
    workers: async () => ({
      wrangler: { configPath: "./wrangler.test.jsonc" },
      // env.DB is the test file's own schema on Postgres (stage 67).
      miniflare: withPostgres({
        // BLOBS in workerd: Miniflare's R2, a Bucket as the Node host's S3 is (packages/db bucket.ts).
        // The S3 client does not run in workerd (it needs DOMParser); the Node suites use the local S3.
        r2Buckets: ["BLOBS"],
        bindings: {
          // The fake OAuth provider, a module of the connections process (stage 73); this pool has
          // no connections process, so nothing is offered here.
          INTEGRATIONS_FAKE_PROVIDER: "true",
          APP_ORIGIN: "http://crm.test",
          // No Turnstile secret, whatever .dev.vars says (local dev sets Cloudflare's test key,
          // scripts/dev-setup.mjs): the forms tests answer as a runner with none.
          TURNSTILE_SECRET_KEY: "",
          // No local checks server, whatever .dev.vars says: a test that wants one binds its own.
          COS_CHECKS_URL: "",
        },
      }),
    }),
    // The bucket and the rate limits the Node host binds (test/workers-env.ts, stage 68 step 11).
    setupFiles: postgresSetupFiles(["./test/workers-env.ts", ...setupFiles]),
  });
