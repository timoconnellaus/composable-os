// The checks themselves run in Node (they are what the container runs), on real extensions: the
// tests spawn vitest in workerd for each, so they are slow and get a long timeout.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    testTimeout: 240_000,
    hookTimeout: 60_000,
  },
});
