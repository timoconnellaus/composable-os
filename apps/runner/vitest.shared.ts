import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { postgresSetupFiles, withPostgres } from "@composable-os/db/testing/vitest";
import { bundleGatekeeper } from "./vitest.gatekeepers.ts";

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
          // Stage 6a: the fake OAuth provider and gatekeeper (fake transports only, no accounts).
          INTEGRATIONS_FAKE_PROVIDER: "true",
          APP_ORIGIN: "http://crm.test",
          // No Turnstile secret, whatever .dev.vars says (local dev sets Cloudflare's test key,
          // scripts/dev-setup.mjs): the forms tests answer as a runner with none.
          TURNSTILE_SECRET_KEY: "",
          // No local checks server, whatever .dev.vars says: a test that wants one binds its own.
          COS_CHECKS_URL: "",
        },
        serviceBindings: {
          GATEKEEPER_ACCOUNTING_FAKE: {
            name: "cos-gatekeeper-accounting-fake",
            entrypoint: "GatekeeperVendor",
          },
          GATEKEEPER_BOOKING_SYSTEM_FAKE: {
            name: "cos-gatekeeper-booking-system-fake",
            entrypoint: "GatekeeperVendor",
          },
          // What a test does to the fake books, as a bookkeeper (or a failing network) would.
          TEST_ACCOUNTING_BOOKS: {
            name: "cos-gatekeeper-accounting-fake",
            entrypoint: "FakeBooksControl",
          },
          // What a test does to the fake booking site, as the business (or a failing network) would.
          TEST_BOOKING_SYSTEM: {
            name: "cos-gatekeeper-booking-system-fake",
            entrypoint: "FakeBookingSystemControl",
          },
        },
        workers: [
          {
            name: "cos-gatekeeper-accounting-fake",
            modules: true,
            scriptPath: await bundleGatekeeper("accounting-fake"),
            compatibilityDate: "2026-09-04",
            compatibilityFlags: ["allow_irrevocable_stub_storage"],
            durableObjects: {
              FAKE_BOOKS: { className: "FakeAccountingBooks", useSQLite: true },
              // Reached only as a facet; declared so the runtime registers the class.
              FAKE_ACCOUNTING_GATEKEEPER: {
                className: "FakeAccountingGatekeeper",
                useSQLite: true,
              },
            },
          },
          {
            name: "cos-gatekeeper-booking-system-fake",
            modules: true,
            scriptPath: await bundleGatekeeper("booking-system-fake"),
            compatibilityDate: "2026-09-04",
            compatibilityFlags: ["allow_irrevocable_stub_storage"],
            durableObjects: {
              FAKE_BOOKING_SITE: { className: "FakeBookingSite", useSQLite: true },
              // Reached only as a facet; declared so the runtime registers the class.
              FAKE_BOOKING_SYSTEM_GATEKEEPER: {
                className: "FakeBookingSystemGatekeeper",
                useSQLite: true,
              },
            },
          },
        ],
      }),
    }),
    // The bucket and the rate limits the Node host binds (test/workers-env.ts, stage 68 step 11).
    setupFiles: postgresSetupFiles(["./test/workers-env.ts", ...setupFiles]),
  });
