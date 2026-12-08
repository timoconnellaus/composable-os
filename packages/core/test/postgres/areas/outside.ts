// The outside area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/form-questions.test.ts",
    "test/native-redirects.test.ts",
    "test/public-scope.test.ts",
    "test/visibility-one-seam.test.ts",
  ],
  knownFailures: {},
};
