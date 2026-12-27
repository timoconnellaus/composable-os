// The products' scenarios and product tests (stage 91 Part H), on cos-runner's host: the product
// harness (`@composable-os/products/testing`) is built on it, and core depends on the products
// package, so they run here. Their own run, with the harness's runtime as a setup file, so the
// runner's own files run as they would without them.
//
// COS_PRODUCT_REPOSITORY (stage 92 Part C, `cos product test`): the root of a product repository,
// whose products' scenarios and product tests run here instead of this repository's, with
// COS_PRODUCTS its catalogue. Its files import the product framework and the demo data's by
// name; they are this checkout's (the platform version the repository pins), the same modules the
// harness's runtime is given to, and vitest is the runner's.
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mergeConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import { runnerTestConfig } from "./vitest.shared.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const platform = resolve(here, "../..");
const repository = process.env.COS_PRODUCT_REPOSITORY?.trim();

/** The test files of a product repository at `root`, as globs from this folder. */
export function productRepositoryTests(root: string): string[] {
  const from = relative(here, isAbsolute(root) ? root : resolve(process.cwd(), root));
  return [
    `${from}/products/*/scenarios/**/*.test.ts`,
    `${from}/products/*/test/**/*.test.ts`,
    `${from}/products/test/**/*.test.ts`,
  ];
}

/**
 * The product tests first (`products/test/workerd/<id>.test.ts`): each loads its product's whole
 * demo, and the gym's takes longer than every other file together. Vitest starts a file it has no
 * timings for by its size, and these are the smallest files here.
 */
class LongestFirst extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const first = (file: TestSpecification) => /\/test\/workerd\/(?!modules-)/.test(file.moduleId);
    const sorted = await super.sort(files);
    return [...sorted.filter(first), ...sorted.filter((file) => !first(file))];
  }
}

const config = runnerTestConfig({
  include: repository
    ? productRepositoryTests(repository)
    : ["../../products/*/scenarios/**/*.test.ts", "../../products/test/workerd/**/*.test.ts"],
  setupFiles: [resolve(here, "test/products/harness.ts")],
  // No payment provider: a demo's paid parts are left out, as they are for a business that takes no
  // payments (test/no-payments-demo.test.ts). test/demo.test.ts loads the fixture's paid ones.
  bindings: { PAYMENTS_FAKE_PROVIDER: "", PAYMENTS_FAKE_WEBHOOK_SECRET: "" },
  test: { sequence: { sequencer: LongestFirst }, passWithNoTests: true },
});

export default repository
  ? mergeConfig(config, {
      resolve: {
        alias: [
          {
            find: /^@composable-os\/products$/,
            replacement: resolve(platform, "products/src/index.ts"),
          },
          {
            find: /^@composable-os\/products\/testing$/,
            replacement: resolve(platform, "products/src/testing/index.ts"),
          },
          {
            find: /^@composable-os\/products\/testing\/modules$/,
            replacement: resolve(platform, "products/src/testing/modules.ts"),
          },
          {
            find: /^@composable-os\/products\/testing\/suite$/,
            replacement: resolve(platform, "products/src/testing/suite.ts"),
          },
          {
            find: /^@composable-os\/demo-data$/,
            replacement: resolve(platform, "packages/demo-data/src/index.ts"),
          },
        ],
        dedupe: ["vitest"],
      },
      server: { fs: { allow: [platform, resolve(repository)] } },
    })
  : config;
