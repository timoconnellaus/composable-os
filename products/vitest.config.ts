import { configDefaults, defineConfig } from "vitest/config";

// The product test and the scenarios run in workerd, in cos-runner's suite (stage 91 Part H).
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], exclude: [...configDefaults.exclude, "test/workerd/**"] },
});
