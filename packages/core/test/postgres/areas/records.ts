// The records area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/create-many.test.ts",
    "test/duplicates-normalise.test.ts",
    "test/formatted-cells.test.ts",
    "test/number-bounds.test.ts",
    "test/place-fields.test.ts",
    "test/record-tabs.test.ts",
    "test/relative-week.test.ts",
    "test/rich-text.test.ts",
    "test/sdk-core-fields.test.ts",
    "test/text-numbers.test.ts",
  ],
  knownFailures: {},
};
