// Shared Vitest presets.
//
// - `defineNodeTestConfig`: a suite in Node against a real Postgres (stage 68 step 2, ADR 1310
//   decision 25). A test file's environment is `@composable-os/db/testing/env`, with the suite's
//   `bindings` in it. `packages/core` and `packages/db` run so.
// - `defineWorkersTestConfig`: a suite inside workerd through @cloudflare/vitest-plugin, against
//   real bindings, for what has not moved yet: the app and the runner until stage 68 step 11, the
//   gatekeepers and the parts stages 72 to 74 replace until their stage. The last of those deletes
//   this half.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, type Plugin, type ViteUserConfig } from "vitest/config";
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

/** The Node suites' environment, and what a Workers suite reads in its place. */
const NODE_TEST_ENV = realpathSync(
  fileURLToPath(new URL("../db/testing/env.ts", import.meta.url).href),
);
const WORKERS_TEST_ENV = fileURLToPath(new URL("./workers-test-env.ts", import.meta.url).href);

/**
 * In a Workers suite, `@composable-os/db/testing/env` (by any path) is the pool's own `env`: the
 * shared test helpers read one `env` on either runtime.
 */
const workersTestEnv: Plugin = {
  name: "cos-workers-test-env",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (!/(?:^|\/)env(?:\.ts)?$/.test(source)) return null;
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!resolved || resolved.external) return null;
    const file = resolved.id.split("?")[0] ?? resolved.id;
    let real = file;
    try {
      real = realpathSync(file);
    } catch {}
    return real === NODE_TEST_ENV ? WORKERS_TEST_ENV : null;
  },
};

export interface NodeTestConfig {
  include?: string[];
  /** Files run before each test file, e.g. to give the file its own database. */
  setupFiles?: string[];
  /** Files run once before the suite (the Postgres suites' readiness check and template). */
  globalSetup?: string[];
  /** Values put in each test file's `env` (@composable-os/db/testing/env). */
  bindings?: Record<string, unknown>;
  /** The catalogue file the suite is built with, as `WorkersTestConfig.catalogue`. */
  catalogue?: string;
  /** Vite plugins of the suite's own, run before the presets'. */
  plugins?: ViteUserConfig["plugins"];
  /** The suite's own vitest options, over the preset's. */
  test?: NonNullable<ViteUserConfig["test"]>;
}

/**
 * A suite in Node, against the local Postgres (stage 68 step 2). In UTC, as workerd ran the code:
 * a date made or read without a zone (a formula's `dateAdd`, a day's bounds) is the same day on
 * every machine. Set here so the suite's workers inherit it.
 */
export function defineNodeTestConfig({
  include = ["src/**/*.test.ts", "test/**/*.test.ts"],
  setupFiles = [],
  globalSetup,
  bindings = {},
  catalogue,
  plugins = [],
  test = {},
}: NodeTestConfig) {
  process.env.TZ = "UTC";
  return defineConfig({
    plugins,
    resolve: { alias: catalogue ? { [CATALOGUE_MODULE]: catalogue } : productsAlias() },
    test: {
      environment: "node",
      include,
      setupFiles,
      ...(globalSetup ? { globalSetup } : {}),
      provide: { cosTestBindings: bindings },
      testTimeout: 20_000,
      hookTimeout: 60_000,
      ...test,
    },
  });
}

export function defineWorkersTestConfig({
  workers,
  setupFiles = [],
  globalSetup,
  include = ["src/**/*.test.ts", "test/**/*.test.ts"],
  catalogue,
}: WorkersTestConfig) {
  return defineConfig({
    plugins: [workersTestEnv, cloudflareTest(workers)],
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
