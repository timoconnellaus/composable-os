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
    "test/rows-read.test.ts",
    "test/s35-6.test.ts",
    "test/setup.test.ts",
    "test/support.test.ts",
    "test/today-items.test.ts",
    "test/today-reach.test.ts",
    "test/today.test.ts",
  ],
  knownFailures: {
    "test/support.test.ts": [
      // The test reads a jsonb input with String(): "[object Object]".
      {
        name: "approve creates a separate support user until the grant expires; revoke ends it",
        until: "the platform area: the test reads core_audit.input with String() (jsonColumn)",
      },
    ],
    // host.takings (Finance's salesTotal) is left out on Postgres, and so counts four statements more; cause not traced in step 9's first part.
    "test/today.test.ts": [
      {
        name: "is Sales' net for the local day, a refund today of an older sale taken off",
        until: "the finance area: salesTotal under Today's host.takings",
      },
      {
        name: "an item that fails when read costs one failed statement, is left out, and is shown to admins",
        until: "the finance area: salesTotal under Today's host.takings",
      },
    ],
  },
};
