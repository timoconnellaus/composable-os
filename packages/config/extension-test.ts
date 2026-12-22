// The test config every extension uses (stage 69 step 8, ADR 1310 decision 25): its tests in plain
// Node vitest, with the SDK's host faked in memory (`createTestHost` in `@composable-os/sdk/testing`).
// A pack's `vitest.config.ts`, `cos ext test` on a developer's machine and the builder's checks (the
// checks function, apps/checks) all run this one config, so a test that passes on one passes on the
// others. It replaces the Workers pool these tests ran in (workerd), which runs no extension test.
//
// It imports nothing of the Workers pool, so the checks image needs none of it.
//
// - In UTC, as the sandbox runs the code: a date made or read without a zone is the same day on
//   every machine.
// - `fetch` throws at once (extension-test-setup.ts): an extension's code has no network in the
//   sandbox, and its tests have none in the checks function; on a developer's machine the same test
//   fails the same way, never by reaching the internet.
import { fileURLToPath } from "node:url";
import { defineConfig, type ViteUserConfig } from "vitest/config";

const NO_NETWORK = fileURLToPath(new URL("./extension-test-setup.ts", import.meta.url).href);

export interface ExtensionTestConfig {
  /** The test files; by default every `*.test.ts` under the extension. */
  include?: string[];
  /** Files run before each test file, after the one that takes the network away. */
  setupFiles?: string[];
  /** The suite's own vitest options, over the preset's. */
  test?: NonNullable<ViteUserConfig["test"]>;
}

export function defineExtensionTestConfig({
  include = ["**/*.test.ts"],
  setupFiles = [],
  test = {},
}: ExtensionTestConfig = {}) {
  process.env.TZ = "UTC";
  return defineConfig({
    test: {
      environment: "node",
      include,
      exclude: ["**/node_modules/**", "**/dist/**"],
      setupFiles: [NO_NETWORK, ...setupFiles],
      testTimeout: 20_000,
      hookTimeout: 60_000,
      ...test,
    },
  });
}
