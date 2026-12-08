import { configDefaults, defineConfig } from "vitest/config";
import { productsAlias } from "../packages/product/src/node.ts";

// The product test and the scenarios run in workerd, in cos-runner's suite (stage 91 Part H).
// COS_PRODUCTS (stage 92 Part A) names the catalogue the checks read, as it does for a build.
export default defineConfig({
  resolve: { alias: productsAlias() },
  test: { include: ["test/**/*.test.ts"], exclude: [...configDefaults.exclude, "test/workerd/**"] },
});
