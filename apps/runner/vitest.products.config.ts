// The products' scenarios and product tests (stage 91 Part H), on cos-runner's host: the product
// harness (`@composable-os/products/testing`) is built on it, and core depends on the products
// package, so they run here. Their own run, with the harness's runtime as a setup file, so the
// runner's own files run as they would without them.
import { runnerTestConfig } from "./vitest.shared.ts";

export default runnerTestConfig(
  ["../../products/*/scenarios/**/*.test.ts", "../../products/test/workerd/**/*.test.ts"],
  ["./test/products/harness.ts"],
);
