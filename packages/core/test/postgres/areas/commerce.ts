// The commerce area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/entitlements.test.ts",
    "test/shipped.test.ts",
    "test/subscription-sweep-hourly.test.ts",
  ],
  knownFailures: {
    "test/entitlements.test.ts": [
      // The CSV import writes its organisations with json_extract over json_each (records/import).
      {
        name: "counts every person and organisation an import would create",
        until: "the records area",
      },
      // Meters D1's rows_read through a Proxy on env.DB, which the Postgres run has not.
      {
        name: "reads only live index entries to count, and nothing at all without a limit",
        until: "the foundation's statement meter",
      },
    ],
  },
};
