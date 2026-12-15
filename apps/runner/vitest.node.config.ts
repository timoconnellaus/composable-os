// cos-runner's suite in Node (stage 68 step 11, ADR 1310 decision 25): its test files against the
// local Postgres and S3, with the bindings the Node host gives the runner (test/node/setup.ts).
// The files still on the Workers pool, until the stage that replaces what they reach, are listed
// in test/on-workers.ts with that stage, and run by vitest.config.ts.
import { fileURLToPath } from "node:url";
import { textModules } from "@composable-os/config/text-modules";
import { defineNodeTestConfig, TEST_CATALOGUE } from "@composable-os/config/vitest";
import { ON_WORKERS } from "./test/on-workers.ts";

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
    COS_TEST_ENVIRONMENT: "",
    APPROVAL_FLOOR: "",
    COS_CHECKS_URL: "",
    APP_ORIGIN: "http://crm.test",
    INTEGRATIONS_FAKE_PROVIDER: "true",
    TURNSTILE_SECRET_KEY: "",
    // The payments module's fake provider (stage 73 step 4), off localhost with its own secret.
    PAYMENTS_FAKE_PROVIDER: "true",
    PAYMENTS_FAKE_WEBHOOK_SECRET: "fake-payments-test-secret",
  },
  test: {
    exclude: Object.keys(ON_WORKERS),
    alias: { "cloudflare:workers": here("./test/node/workers-shim.ts") },
    maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
    hookTimeout: 120_000,
  },
});
