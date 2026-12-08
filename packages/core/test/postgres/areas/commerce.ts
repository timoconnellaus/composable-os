// The commerce area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/entitlements.test.ts",
    "test/sellable-finance.test.ts",
    "test/shipped.test.ts",
    "test/subscription-sweep-hourly.test.ts",
  ],
  knownFailures: {},
};
