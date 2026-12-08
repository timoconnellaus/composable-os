// The records area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

/** What each known failure waits on: the first statement it fails on is another area's or step's. */
const U = {
  outsideMatch: "the outside area: outside/erase.ts's json_each(m.candidates)",
  buildErase:
    "the extensions area: build/erase.ts's core_build_change scan (jsonb in a text concatenation)",
  folded: "the outside area: customers/accounts.ts's folded address (instr)",
  suggested: "the messaging area: sync/ingest.ts's max() of two instants",
  threadRefs:
    "the ai area: operations/assistant.ts's json_each insert into core_assistant_thread_refs",
  aiSummary: "the ai area: ai/summaries.ts's json_each over core_ai_summary.sources",
  notesScope: "the outside area: visibility/notes.ts's (SELECT NULL WHERE 0)",
  meter: "the foundation's statement meter on Postgres",
  related: "the extensions area: extensions/schema.ts's json_each(r2.<column>) related filter",
  extHelpers: "the extensions area: test/extension-helpers.ts's columns() (pragma_table_info)",
  visRecords: "the outside area: visibility/records.ts's json_each in withAuthorValues",
  querySql: "stage 67 step 8: query.sql on Postgres",
  bookings: "the bookings area: agreements/people.ts's json_each and json_group_array",
  staffing: "the staffing area: staffing/rosterers.ts's json_extract on the manifest",
  step7: "stage 67 step 7: the reconciler",
  approvals: "the platform area: operations/approval.ts's parse() of a jsonb input",
} as const;

export const area: PostgresArea = {
  files: [
    "test/record-tabs.test.ts",
    "test/affiliation.test.ts",
    "test/count.test.ts",
    "test/create-many.test.ts",
    "test/duplicates-normalise.test.ts",
    "test/duplicates.test.ts",
    "test/erase-assistant.test.ts",
    "test/erase-stores.test.ts",
    "test/erase.test.ts",
    "test/filter.test.ts",
    "test/folded-address.test.ts",
    "test/formatted-cells.test.ts",
    "test/import-export.test.ts",
    "test/merge.test.ts",
    "test/note-kinds.test.ts",
    "test/number-bounds.test.ts",
    "test/organisation.test.ts",
    "test/parties.test.ts",
    "test/person-codes.test.ts",
    "test/person.test.ts",
    "test/place-fields.test.ts",
    "test/record-files.test.ts",
    "test/record.test.ts",
    "test/relative-week.test.ts",
    "test/restricted-fields.test.ts",
    "test/restricted-permissions.test.ts",
    "test/rich-text.test.ts",
    "test/sdk-core-fields.test.ts",
    "test/states-customer.test.ts",
    "test/states.test.ts",
    "test/text-numbers.test.ts",
    "test/transition-race.test.ts",
    "test/trash-states-and-fold.test.ts",
    "test/trash.test.ts",
    "test/view-audit.test.ts",
    "test/views.test.ts",
  ],
  knownFailures: {
    "test/erase-stores.test.ts": [
      { name: "leaves nothing identifying the person anywhere", until: U.suggested },
      {
        name: "re-ingested mail drops an erased address: no links, payload entry, suggestion or body",
        until: U.folded,
      },
      {
        name: "keeps a body a person is still on, rewritten without the organisation's terms",
        until: U.suggested,
      },
      {
        name: "a person erase still drops the body of an email the organisation is still on",
        until: U.suggested,
      },
      { name: "re-applies an erasure after a restore brings the record back", until: U.folded },
    ],
    "test/erase.test.ts": [
      {
        name: "hard-deletes the person and redacts their personal data in the audit log",
        until: U.folded,
      },
      {
        name: "redacts pending actions that touch or mention the person and rejects waiting ones",
        until: U.folded,
      },
    ],
    "test/folded-address.test.ts": [
      {
        name: "drops a +tag on every domain, folds no dots, and is the same in code and in the database",
        until: U.folded,
      },
      // EXPLAIN QUERY PLAN and D1's rows_written on env.DB.
      {
        name: "is looked up through migration 0955's index, and writing an address costs no more for it",
        until: U.meter,
      },
    ],
    "test/person-codes.test.ts": [
      {
        name: "one identification runs a bounded handful of statements, each with few bound values",
        until: U.meter,
      },
    ],
    "test/record.test.ts": [{ name: "stores every type and reads it back", until: U.related }],
    "test/trash.test.ts": [
      {
        name: "hard-deletes activities and tasks deleted more than 30 days ago, with links and search entries",
        until: U.bookings,
      },
    ],
  },
};
