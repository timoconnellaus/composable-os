// cos-runner's own tests (vitest.shared.ts says how the suite runs), built with the platform's
// catalogue and the fixture's variant fixture-b (stage 92 Part D), for the tests that hold a
// deployment to another product than its host's.
import { fileURLToPath } from "node:url";
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { postgresSuite } from "@composable-os/db/testing/postgres-suite";
import { knownFailures } from "./test/known-failures.ts";
import { runnerTestConfig } from "./vitest.shared.ts";

export default postgresSuite(
  runnerTestConfig(["src/**/*.test.ts", "test/**/*.test.ts"], [], TEST_CATALOGUE),
  { root: fileURLToPath(new URL(".", import.meta.url)), knownFailures },
);
