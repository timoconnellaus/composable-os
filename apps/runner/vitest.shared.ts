// cos-runner's suites in Node (stage 68 step 11, ADR 1310 decision 25): the preset its own files
// (vitest.node.config.ts) and the products' scenarios and product tests (vitest.products.config.ts)
// share, so both run on one test host: the local Postgres and S3, with the bindings the Node host
// gives the runner (test/node/setup.ts).
import { fileURLToPath } from "node:url";
import { textModules } from "@composable-os/config/text-modules";
import { defineNodeTestConfig, type NodeTestConfig } from "@composable-os/config/vitest";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * `include` its test files, with `setupFiles` after the ones that start the runner and `bindings`
 * over the ones below.
 */
export const runnerTestConfig = ({
  include,
  setupFiles = [],
  catalogue,
  bindings = {},
  test = {},
}: Pick<NodeTestConfig, "include" | "setupFiles" | "catalogue" | "bindings" | "test">) =>
  defineNodeTestConfig({
    catalogue,
    plugins: [textModules()],
    include,
    globalSetup: [
      here("../../packages/db/testing/postgres-global-setup.ts"),
      here("../../packages/db/testing/postgres-template-setup.ts"),
    ],
    setupFiles: [
      here("../../packages/db/testing/postgres-env-db.ts"),
      here("./test/node/setup.ts"),
      ...setupFiles,
    ],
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
      // The email-send module (stage 73 step 6): the domains a sender may use and the colleagues'.
      // No AWS keys: SES is signed with the box's role, which the fake SES answers for
      // (test/fake-ses.ts), so nothing else in the suite reaches AWS.
      ALLOWED_SENDER_DOMAINS: "example.com",
      INTERNAL_DOMAINS: "example.com",
      ...bindings,
    },
    test: {
      alias: { "cloudflare:workers": here("./test/node/workers-shim.ts") },
      maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
      hookTimeout: 120_000,
      ...test,
    },
  });
