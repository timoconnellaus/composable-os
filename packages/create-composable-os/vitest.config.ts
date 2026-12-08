// The CLI's tests, built with the platform's catalogue and the fixture's variant fixture-b (stage 92
// Part D): a fleet's clients run two products, and a release's products.json carries both.
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@composable-os/products/catalogue": TEST_CATALOGUE } },
  test: { include: ["test/**/*.test.ts"], testTimeout: 60_000 },
});
