// cos-runner's test files on Postgres (stage 67 step 10), kept as packages/core's areas are: a file
// is listed only when every case passes on Postgres but its known failures, each with what makes it
// pass. A known failure runs as `it.fails`, so it turns red the day it passes. Try a file with
// `COS_POSTGRES_FILES=test/x.test.ts pnpm exec vitest run -c vitest.postgres.config.ts`.
//
// From CI's survey (2026-12-08) of the 86 files in two of its three shards (the third's D1 run
// failed first): 8 pass whole. The others wait on core's SQL (stage 67
// step 5's areas: the shipped packs' install and the pipeline run through it).
import type { PostgresList } from "@composable-os/db/testing/postgres-suite";

export const list: PostgresList = {
  files: [
    "test/ai-hosted.test.ts",
    "test/fake-pages.test.ts",
    "test/renamed-contract.test.ts",
    "test/s81-6.test.ts",
    "test/shipped-list.test.ts",
    "test/sync-adapters.test.ts",
    "test/sync-cursor-pages.test.ts",
    "test/typecheck.test.ts",
  ],
  knownFailures: {},
};
