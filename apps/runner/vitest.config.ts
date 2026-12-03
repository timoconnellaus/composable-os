// cos-runner's own tests (vitest.shared.ts says how the suite runs).
import { runnerTestConfig } from "./vitest.shared.ts";

export default runnerTestConfig(["src/**/*.test.ts", "test/**/*.test.ts"]);
