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
    "test/approval-names.test.ts",
    "test/batch.test.ts",
    "test/by-hand.test.ts",
    "test/dry-run.test.ts",
    "test/gate.test.ts",
    "test/grants.test.ts",
    "test/ids.test.ts",
    "test/open-operations.test.ts",
    "test/pipeline.test.ts",
    "test/reader-approval.test.ts",
    "test/redact-env-names.test.ts",
    "test/redact.test.ts",
    "test/retention.test.ts",
    "test/support.test.ts",
  ],
  knownFailures: {
    // Tagging a record: `ON CONFLICT ("name")` in src/records/tags.ts, where Postgres's unique key
    // is on `lower(name)`.
    "test/batch.test.ts": [
      {
        name: "sets fields and tags on every person, with a diff and timeline post each",
        until: "the records area: ON CONFLICT in src/records/tags.ts",
      },
      {
        name: "sets owner, industry, parent and tags, posting timeline changes for owner and parent",
        until: "the records area: ON CONFLICT in src/records/tags.ts",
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
      // person.list orders by `display_name COLLATE NOCASE` (src/list.ts).
      {
        name: "does not audit human reads",
        until: "the records area: COLLATE NOCASE in src/list.ts",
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
