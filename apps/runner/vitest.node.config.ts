// cos-runner's suite in Node (stage 68 step 11, ADR 1310 decision 25): its test files against the
// local Postgres and S3, with the bindings the Node host gives the runner (test/node/setup.ts).
// Every file of test/ runs here: the last ones on the Workers pool reached the accounting and
// booking-system fake gatekeepers, deleted with them in stage 73 step 9.
import { TEST_CATALOGUE } from "@composable-os/config/vitest";
import { runnerTestConfig } from "./vitest.shared.ts";

export default runnerTestConfig({ catalogue: TEST_CATALOGUE, include: ["test/**/*.test.ts"] });
