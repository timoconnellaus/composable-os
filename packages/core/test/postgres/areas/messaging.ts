// The messaging area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/archetype-mark.test.ts",
    "test/automation-summary.test.ts",
    "test/automations.test.ts",
    "test/digest.test.ts",
    "test/routine-mail-standing.test.ts",
  ],
  knownFailures: {},
};
