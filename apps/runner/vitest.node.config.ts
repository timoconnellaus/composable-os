// cos-runner's suite in Node (stage 68 step 11, ADR 1310 decision 25): its test files against the
// local Postgres and S3, with the bindings the Node host gives the runner (test/node/setup.ts).
// Every file of test/ runs here: the last ones on the Workers pool reached the accounting and
// booking-system fake gatekeepers, deleted with them in stage 73 step 9.
import { fileURLToPath } from "node:url";
import { textModules } from "@composable-os/config/text-modules";
import { defineNodeTestConfig, TEST_CATALOGUE } from "@composable-os/config/vitest";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineNodeTestConfig({
  catalogue: TEST_CATALOGUE,
  plugins: [textModules()],
  include: ["test/**/*.test.ts"],
  globalSetup: [
    here("../../packages/db/testing/postgres-global-setup.ts"),
    here("../../packages/db/testing/postgres-template-setup.ts"),
  ],
  setupFiles: [here("../../packages/db/testing/postgres-env-db.ts"), "./test/node/setup.ts"],
  bindings: {
    // What wrangler.jsonc's vars and the Workers suite's bindings gave the runner.
    COS_PACKS: "*",
    COS_ORG_EXTENSIONS: "",
    // The packs whose suites run a second time in the host process (ADR 2600, scripts/test.mjs).
    COS_IN_HOST_PACKS: process.env.COS_TEST_IN_HOST_PACKS ?? "",
    COS_TEST_ENVIRONMENT: "",
    APPROVAL_FLOOR: "",
    COS_CHECKS_URL: "",
    APP_ORIGIN: "http://crm.test",
    INTEGRATIONS_FAKE_PROVIDER: "true",
    TURNSTILE_SECRET_KEY: "",
    // The payments module's fake provider (stage 73 step 4), off localhost with its own secret.
    PAYMENTS_FAKE_PROVIDER: "true",
    PAYMENTS_FAKE_WEBHOOK_SECRET: "fake-payments-test-secret",
    // The text module's fake provider and the business's sender number (stage 73 step 5).
    TEXT_PROVIDER: "fake",
    TEXT_SENDER_NUMBER: "+61400000999",
    TEXT_FAKE_WEBHOOK_SECRET: "fake-text-test-secret",
    // The push module's fake provider (stage 148).
    PUSH_PROVIDER: "fake",
    PUSH_FAKE_SECRET: "fake-push-test-secret",
    // The doors module's made-up company (stage 190).
    DOORS_PROVIDER: "fake",
    DOORS_FAKE_SECRET: "fake-doors-test-secret",
    // The email-send module (stage 73 step 6): the domains a sender may use and the colleagues'.
    // No AWS keys: SES is signed with the box's role, which the fake SES answers for
    // (test/fake-ses.ts), so nothing else in the suite reaches AWS.
    ALLOWED_SENDER_DOMAINS: "example.com",
    INTERNAL_DOMAINS: "example.com",
  },
  test: {
    alias: { "cloudflare:workers": here("./test/node/workers-shim.ts") },
    maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
    hookTimeout: 120_000,
  },
});
