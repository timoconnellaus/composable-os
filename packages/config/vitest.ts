// Shared Vitest preset: every Worker and Worker-facing package runs its tests inside workerd through
// @cloudflare/vitest-plugin (the renamed @cloudflare/vitest-pool-workers), against real bindings.

import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
// COS_PRODUCTS (stage 92 Part A): a test run is for the catalogue a build is for, as a build is.
import { CATALOGUE_MODULE, productsAlias } from "../product/src/node.ts";

/**
 * The platform's catalogue and `fixture-b`, the fixture's variant (products/test/catalogue.ts): for a
 * suite that needs a second product (stage 92 Part D).
 */
export const TEST_CATALOGUE = fileURLToPath(
  // .href: a pack's typecheck reads this file with the DOM's URL, which node's types do not take.
  new URL("../../products/test/catalogue.ts", import.meta.url).href,
);

type CloudflareTestOptions = Parameters<typeof cloudflareTest>[0];

export interface WorkersTestConfig {
  /** Options for the Workers pool: a wrangler config path, extra Miniflare bindings, and so on. */
  workers: CloudflareTestOptions;
  /** Files run before each test file, e.g. to give the file its own schema. */
  setupFiles?: string[];
  /** Files run once before the suite, in Node (the Postgres suites' readiness check). */
  globalSetup?: string[];
  include?: string[];
  /**
   * The catalogue file the suite is built with, in place of COS_PRODUCTS's or the platform's: a
   * suite that needs a test's variant of the fixture (stage 92 Part D, `fixture-<name>`).
   */
  catalogue?: string;
}

export function defineWorkersTestConfig({
  workers,
  setupFiles = [],
  globalSetup,
  include = ["src/**/*.test.ts", "test/**/*.test.ts"],
  catalogue,
}: WorkersTestConfig) {
  return defineConfig({
    plugins: [cloudflareTest(workers)],
    resolve: { alias: catalogue ? { [CATALOGUE_MODULE]: catalogue } : productsAlias() },
    test: {
      include,
      setupFiles,
      ...(globalSetup ? { globalSetup } : {}),
      testTimeout: 20_000,
      // beforeAll hooks boot Durable Objects and, in cos-runner, load the bundled TypeScript
      // compiler; on shared CI runners that can exceed vitest's 10s default.
      hookTimeout: 60_000,
    },
  });
}
