// The commerce area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/account-orders.test.ts",
    "test/entitlements.test.ts",
    "test/sellable-finance.test.ts",
    "test/shipped.test.ts",
    "test/stock-moves.test.ts",
    "test/stock.test.ts",
    "test/subscription-sweep-hourly.test.ts",
  ],
  knownFailures: {
    "test/entitlements.test.ts": [
      // The CSV import writes its organisations with json_extract over json_each (records/import).
      {
        name: "counts every person and organisation an import would create",
        until: "the records area",
      },
    ],
  },
};
