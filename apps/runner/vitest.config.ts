// cos-runner's tests still on the Workers pool (test/on-workers.ts, each with the stage that moves
// it; the rest run in Node, vitest.node.config.ts; vitest.shared.ts says how the suite runs), built with the platform's
// catalogue and the fixture's variant fixture-b (stage 92 Part D), for the tests that hold a
// deployment to another product than its host's.
import { fileURLToPath } from "node:url";
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { postgresSuite } from "@composable-os/db/testing/postgres-suite";
import { knownFailures } from "./test/known-failures.ts";
import { ON_WORKERS } from "./test/on-workers.ts";
import { runnerTestConfig } from "./vitest.shared.ts";

export default postgresSuite(runnerTestConfig(Object.keys(ON_WORKERS), [], TEST_CATALOGUE), {
  root: fileURLToPath(new URL(".", import.meta.url)),
  knownFailures,
});
