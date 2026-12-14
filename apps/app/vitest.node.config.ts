// cos-app's suite in Node (stage 68 step 11, ADR 1310 decision 25): its test files against the
// local Postgres and S3, with the bindings the Node host gives the app (test/node/setup.ts), and
// the Node-side tooling's tests (test-node/). The files still on the Workers pool, until the stage
// that replaces what they reach, are listed in test/on-workers.ts and run by vitest.config.ts.
import { fileURLToPath } from "node:url";
import { textModules } from "@composable-os/config/text-modules";
import { defineNodeTestConfig } from "@composable-os/config/vitest";
import { mergeConfig } from "vitest/config";
import { configuratorSpecs } from "./src/components/integrations/configurator/vite-plugin.ts";
import { IMPORT_CLOUDFLARE } from "./src/node/import-cloudflare.ts";
import { DEFAULT_VARS } from "./src/node/settings.ts";
import { ON_WORKERS } from "./test/on-workers.ts";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default mergeConfig(
  defineNodeTestConfig({
    plugins: [textModules()],
    include: ["src/**/*.test.ts", "test/**/*.test.{ts,tsx}", "test-node/**/*.test.ts"],
    globalSetup: [
      here("../../packages/db/testing/postgres-global-setup.ts"),
      here("../../packages/db/testing/postgres-template-setup.ts"),
    ],
    setupFiles: [here("../../packages/db/testing/postgres-env-db.ts"), "./test/node/setup.ts"],
    bindings: {
      // The deployment's defaults, as the Node host starts with them (src/node/settings.ts).
      ...DEFAULT_VARS,
      COS_DATABASE: "postgres",
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-123",
      // The scripted stand-ins answer every model role.
      AI_FAKE_MODEL: "true",
      AI_FAKE_VOICE: "true",
    },
    test: {
      exclude: Object.keys(ON_WORKERS),
      alias: {
        "cloudflare:workers": here("./src/node/workers-shim.ts"),
        "cloudflare:email": here("./src/node/email-shim.ts"),
      },
      // Loaded by Vite, so their imports of the Workers' modules reach the stand-ins.
      server: { deps: { inline: IMPORT_CLOUDFLARE } },
      maxWorkers: Number(process.env.COS_POSTGRES_WORKERS) || 4,
      testTimeout: 60_000,
      hookTimeout: 120_000,
    },
  }),
  {
    plugins: [
      // Gatekeeper resource pickers: the vendored configurator specs, rendered with our runtime.
      configuratorSpecs(),
      // The admin build's screen fingerprints (screens-plugin.ts): none in these tests.
      {
        name: "cos-screens-built-stub",
        resolveId: (id: string) =>
          id === "virtual:cos-screens-built" ? "\0cos-screens-built" : null,
        load: (id: string) =>
          id === "\0cos-screens-built" ? "export const BUILT_SCREENS = {};" : null,
      },
    ],
    resolve: {
      alias: {
        "#/server/call-operation": here("./test/stubs/call-operation.ts"),
        "#": here("./src"),
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify("0.0.0-test"),
      __APP_COMMIT__: JSON.stringify("test"),
    },
  },
);
