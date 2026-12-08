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
    "test/assignment.test.ts",
    "test/batch.test.ts",
    "test/by-hand.test.ts",
    "test/client-scope.test.ts",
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
    "test/support.test.ts",
  ],
  knownFailures: {
    "test/assignment.test.ts": [
      // An object's options read with JSON.parse of a jsonb column (extensions/schema.ts).
      {
        name: "lets an admin add and relabel options, keeps fixed ones, and goes back to defaults",
        until: "the extensions area: JSON.parse in extensions/schema.ts",
      },
      {
        name: "adds one option from a picker without undoing another admin's edit (UI rule U4)",
        until: "the extensions area: JSON.parse in extensions/schema.ts",
      },
    ],
    "test/client-scope.test.ts": [
      // schemaNames reads sqlite_master (dashboards/run.ts).
      {
        name: "keeps each client's schema names apart (dashboards' and Today's validator)",
        until: "the extensions area: sqlite_master in dashboards/run.ts",
      },
    ],
    // Runs migration 0600, a data migration written in SQLite's SQL (json_set, json_extract) for
    // actions queued before the dry-run fix; Postgres's schema starts from the baseline.
    "test/dry-run.test.ts": [
      {
        name: "marks the tool actions pending at upgrade as having run, and rejects nothing",
        until: "stage 67 step 10: the migrations on Postgres",
      },
    ],
    "test/pipeline.test.ts": [
      // src/pipeline.ts counts a read with `max(last_at, excluded.last_at)` (scalar max of two
      // timestamptz has no Postgres form: `greatest`).
      {
        name: "lets AI reads through and counts them per hour instead of auditing each (ADR 0090)",
        until: "the foundation: src/pipeline.ts's read count (greatest)",
      },
    ],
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
