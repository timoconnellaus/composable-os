// The ai area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/a2ui.test.ts",
    "test/adjudicator-reviewers.test.ts",
    "test/ai-deepseek.test.ts",
    "test/ai-gateway.test.ts",
    "test/ai-workers-deepseek.test.ts",
    "test/ai-workers-rest.test.ts",
    "test/assistant.test.ts",
    "test/enrichment.test.ts",
    "test/judge-agents-approvals.test.ts",
    "test/judge-calibration.test.ts",
  ],
  knownFailures: {},
};
