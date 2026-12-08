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
    "test/s35-6.test.ts",
    "test/setup.test.ts",
    "test/support.test.ts",
    "test/today-items.test.ts",
    "test/today-reach.test.ts",
    "test/today.test.ts",
  ],
  knownFailures: {
    "test/assignment.test.ts": [
      // The CSV and records imports insert through json_extract over json_each (operations/import.ts)
      // and compare a json_each list as text (record-import).
      {
        name: "import.csv.commit assigns people and organisations in row order",
        until: "the records area: operations/import.ts and record-import's json_each",
      },
      {
        name: "import.csv.commit assigns organisations imported directly",
        until: "the records area: operations/import.ts and record-import's json_each",
      },
      {
        name: "import.records.commit assigns leads and keeps a given owner",
        until: "the records area: operations/import.ts and record-import's json_each",
      },
      {
        name: "an import chunk adds one state read and one state write",
        until: "the records area: operations/import.ts and record-import's json_each",
      },
      // A record's defaults read with JSON.parse of a jsonb column (operations/record.ts).
      {
        name: "starts new, with the default source setting",
        until: "the records area: applyDefaults in operations/record.ts",
      },
      {
        name: "cannot be set converted or given a deal by hand",
        until: "the records area: applyDefaults in operations/record.ts",
      },
      // SELECT DISTINCT ordered by an expression not selected (ai/summaries.ts).
      {
        name: "read records holding another extension's field (its name has a dot)",
        until: "the ai area: SELECT DISTINCT … ORDER BY in ai/summaries.ts",
      },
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
    "test/permission-grants.test.ts": [
      // Publishing writes `current = 0 … AND current = 1` on a boolean (records/publish.ts).
      {
        name: "a member publishes once granted, is refused without, and the next call after revoking",
        until: "the records area: current = 0/1 in records/publish.ts",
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
    // Today's items run as the query reader, which a test schema lacks (cos_q_none): each item fails and is left out.
    "test/today.test.ts": [
      {
        name: "counts from local midnight, ten hours ahead of UTC, compared with yesterday",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "agrees with a dashboard widget's today preset",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "is not the server's UTC day: the same instant in UTC would be 14 June",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "for an admin, and for a pack role's narrower reach",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "an item its role opens reads only what the role reads: no money, approvals, inbox, People or other pack",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "a role limited to today gets today's window only, never another day's figure",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "a limited role holding a grant is held to the limit too (a grant of another pack's tool)",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "an assistant gets the packs' items and the money, never approvals, checklists, shifts or the inbox",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "lists attention first, then each item's place",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "is Sales' net for the local day, a refund today of an older sale taken off",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "contributes no item, by today.get or today.rows",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "does not grow with the records or the declared items",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      {
        name: "an item that fails when read costs one failed statement, is left out, and is shown to admins",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
    ],
  },
};
