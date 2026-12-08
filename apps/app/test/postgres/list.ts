// cos-app's test files on Postgres (stage 67 step 10), kept as packages/core's areas are: a file
// is listed only when every case passes on Postgres but its known failures, each with what makes it
// pass. A known failure runs as `it.fails`, so it turns red the day it passes. Try a file with
// `COS_POSTGRES_FILES=test/x.test.ts pnpm exec vitest run -c vitest.postgres.config.ts`.
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  // SURVEY (to be replaced by the honest list): every file, to read which pass in CI.
  files: ["test/**/*.test.{ts,tsx}", "src/**/*.test.ts"],
  knownFailures: {},
};
