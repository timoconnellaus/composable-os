// A setup file of the products' run on cos-runner's host (vitest.products.config.ts): gives the product harness
// (`@composable-os/products/testing`, stage 91 Part H) its runtime, loaded when a file asks for a
// product host, and puts the deployed product back after each file.
import { setDeployedProduct, setDeployedTestEnvironment } from "@composable-os/core";
import { provideHarnessRuntime } from "@composable-os/products/testing";
import { afterAll } from "vitest";

let used = false;
provideHarnessRuntime(async () => {
  used = true;
  return (await import("./runtime.ts")).harnessRuntime();
});

afterAll(() => {
  if (!used) return;
  setDeployedProduct(null);
  setDeployedTestEnvironment(null);
});
