// The platform area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/acting-user-cost.test.ts",
    "test/any-staff-tools.test.ts",
    "test/api-contract.test.ts",
    "test/approval-high-risk.test.ts",
    "test/approval-names-visibility.test.ts",
    "test/approval-names.test.ts",
    "test/approvals.test.ts",
    "test/assignment.test.ts",
    "test/batch.test.ts",
    "test/by-hand.test.ts",
    "test/client-scope.test.ts",
    "test/cross-flow.test.ts",
    "test/dry-run.test.ts",
    "test/gate.test.ts",
    "test/grants.test.ts",
    "test/ids.test.ts",
    "test/open-operations.test.ts",
    "test/permission-grants.test.ts",
    "test/pipeline.test.ts",
    "test/reader-approval.test.ts",
    "test/redact-env-names.test.ts",
    "test/redact.test.ts",
    "test/retention.test.ts",
    "test/setup.test.ts",
    "test/support.test.ts",
    "test/today-items.test.ts",
    "test/today-reach.test.ts",
  ],
  knownFailures: {
    // search.global reads core_search with FTS5's MATCH (step 6's `searchDocs` is not yet its reader).
    "test/retention.test.ts": [
      {
        name: "erases a person that MCP read and that a compacted pending action touched",
        until: "the records area: search.global onto searchDocs",
      },
    ],
    // user.list orders by `name COLLATE NOCASE` (src/list.ts).
    "test/support.test.ts": [
      {
        name: "approve creates a separate support user until the grant expires; revoke ends it",
        until: "the records area: COLLATE NOCASE in src/list.ts",
      },
    ],
  },
};
