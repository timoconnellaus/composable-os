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
    "test/cascades-widened.test.ts",
    "test/count.test.ts",
    "test/create-many.test.ts",
    "test/document-field.test.ts",
    "test/duplicates-normalise.test.ts",
    "test/duplicates-relations.test.ts",
    "test/duplicates.test.ts",
    "test/erase-assistant.test.ts",
    "test/erase-stores.test.ts",
    "test/erase.test.ts",
    "test/filter.test.ts",
    "test/folded-address.test.ts",
    "test/formatted-cells.test.ts",
    "test/formula-sql.test.ts",
    "test/import-export.test.ts",
    "test/merge.test.ts",
    "test/note-kinds.test.ts",
    "test/note-levels.test.ts",
    "test/number-bounds.test.ts",
    "test/organisation.test.ts",
    "test/parties.test.ts",
    "test/person-codes.test.ts",
    "test/person-links.test.ts",
    "test/person.test.ts",
    "test/place-fields.test.ts",
    "test/record-files.test.ts",
    "test/record.test.ts",
    "test/relative-week.test.ts",
    "test/restricted-fields.test.ts",
    "test/restricted-permissions.test.ts",
    "test/rich-text.test.ts",
    "test/s89-5-parties.test.ts",
    "test/sdk-core-fields.test.ts",
    "test/states-customer.test.ts",
    "test/states.test.ts",
    "test/text-numbers.test.ts",
    "test/transition-race.test.ts",
    "test/trash-states-and-fold.test.ts",
    "test/trash.test.ts",
    "test/update.test.ts",
    "test/view-audit.test.ts",
    "test/views.test.ts",
  ],
  knownFailures: {
    "test/duplicates.test.ts": [
      // person.merge reads the outside list's matches.
      { name: "person.create, person.update and person.merge", until: U.outsideMatch },
      // person.merge reads the outside list's matches.
      { name: "trashed and merged records close their pairs", until: U.outsideMatch },
      // erase scans builder changes.
      {
        name: "erasing or purging a record removes its pairs, dismissed ones too",
        until: U.buildErase,
      },
      // erase scans builder changes.
      {
        name: "an erased organisation leaves no reason naming it on other pairs",
        until: U.buildErase,
      },
      // every merge fails on the outside list's matches.
      {
        name: "merges 50 groups through person.merge, each audited, and lists failures",
        until: U.outsideMatch,
      },
      // the merges' dry run fails on the outside list's matches.
      { name: "an AI client's bulk merge is one titled change set", until: U.outsideMatch },
    ],
    "test/erase-assistant.test.ts": [
      {
        name: "scrubs every thread that referenced the person, and only those",
        until: U.threadRefs,
      },
      {
        name: "refuses to erase where threads that mention the person cannot be reached",
        until: U.threadRefs,
      },
      { name: "an organisation erase scrubs its id and name", until: U.threadRefs },
    ],
    "test/erase-stores.test.ts": [
      { name: "leaves nothing identifying the person anywhere", until: U.suggested },
      {
        name: "re-ingested mail drops an erased address: no links, payload entry, suggestion or body",
        until: U.folded,
      },
      {
        name: "matches domains, website, street lines and former values, and clears relations",
        until: U.buildErase,
      },
      {
        name: "keeps a body a person is still on, rewritten without the organisation's terms",
        until: U.suggested,
      },
      {
        name: "a person erase still drops the body of an email the organisation is still on",
        until: U.suggested,
      },
      { name: "keeps the snippet only when the body cannot be rewritten", until: U.suggested },
      {
        name: "without blob storage, drops the reference (it cannot rewrite) and keeps the snippet",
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
        name: "still refuses ordinary updates and deletes of audit rows afterwards",
        until: U.buildErase,
      },
      {
        name: "erases records that were merged into the person, and works from Trash",
        until: U.outsideMatch,
      },
      {
        name: "is admin-only and hard-deletes the organisation with its domains and affiliations",
        until: U.buildErase,
      },
      { name: "leaves no personal data in audit content or the search index", until: U.folded },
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
      {
        name: "counts every Person sharing one, one in the Trash too, in two bound values",
        until: U.folded,
      },
    ],
    "test/merge.test.ts": [
      {
        name: "moves emails, phones, affiliations, activities, tasks and tags onto the survivor",
        until: U.outsideMatch,
      },
      {
        name: "gives the survivor the merged person's primary job when it has none",
        until: U.outsideMatch,
      },
      // the gate's dry run of person.merge.
      {
        name: "is destructive, so the gate sends AI merges to review under Balanced",
        until: U.outsideMatch,
      },
    ],
    "test/note-kinds.test.ts": [
      {
        name: "moves to another kind in use, and its sections are rewritten from the template",
        until: U.aiSummary,
      },
      { name: "an erase scrubs a surviving note's sections as well as its body", until: U.folded },
    ],
    "test/parties.test.ts": [
      {
        name: "merge moves the merged person's parties to the one kept, once per role",
        until: U.outsideMatch,
      },
      {
        name: "erase takes the erased person's parties, and clears another party's note naming them",
        until: U.buildErase,
      },
    ],
    "test/person-codes.test.ts": [
      {
        name: "erase removes the Person's codes, cards, PIN and the dependants' codes on their app",
        until: U.folded,
      },
      {
        name: "merge moves cards to the survivor and keeps the survivor's PIN",
        until: U.notesScope,
      },
      {
        name: "one identification runs a bounded handful of statements, each with few bound values",
        until: U.meter,
      },
    ],
    "test/record-files.test.ts": [
      {
        name: "erasing a Person deletes the files of every note about them, and nothing is left readable",
        until: U.buildErase,
      },
      {
        name: "a merge takes a note's files to the survivor: they follow their note",
        until: U.notesScope,
      },
    ],
    "test/record.test.ts": [{ name: "stores every type and reads it back", until: U.related }],
    "test/restricted-fields.test.ts": [
      {
        name: "has no column, no view column and no registry field; its object names it apart",
        until: U.extHelpers,
      },
      // the author's read.
      { name: "is kept apart from the record, read back by its author only", until: U.visRecords },
      // the author's read.
      {
        name: "changing only it leaves the record as it was; an empty value removes it; too long is refused",
        until: U.visRecords,
      },
      {
        name: "record reads, writes, lists, query.sql, search, export and the audit hold none of it",
        until: U.querySql,
      },
      {
        name: "erasing the author deletes their values; another's words naming them lose the terms",
        until: U.folded,
      },
      // the Trash purge.
      { name: "purging a Person from the Trash deletes the values they wrote", until: U.bookings },
      // the author's read.
      {
        name: "1: an object's rename takes its restricted values with it, and erase still reaches them",
        until: U.visRecords,
      },
      // follows from the case before it (its object renamed).
      {
        name: "2: a record erase deletes through a required relation loses its values, whoever wrote them",
        until: U.visRecords,
      },
    ],
    "test/restricted-permissions.test.ts": [
      {
        name: "admins and accounts granted the rosterers' permission roster; nobody else",
        until: U.staffing,
      },
      {
        name: "a deactivated account, or a pack no longer active, makes nobody a rosterer by grant",
        until: U.staffing,
      },
      {
        name: "the numbers are the pack's settings, stored or declared, within bounds",
        until: U.staffing,
      },
    ],
    "test/states.test.ts": [
      {
        name: "queues an allowed move without writing history, and writes it when a person approves",
        until: U.approvals,
      },
    ],
    "test/trash-states-and-fold.test.ts": [
      // the fold check's group_concat (extensions/reconciler.ts).
      {
        name: "is refused while live records would clash once folded, naming them",
        until: U.step7,
      },
    ],
    "test/trash.test.ts": [
      {
        name: "hard-deletes only records deleted more than 30 days ago, and audits it as an automation",
        until: U.bookings,
      },
      {
        name: "hard-deletes activities and tasks deleted more than 30 days ago, with links and search entries",
        until: U.bookings,
      },
      { name: "works through a backlog in rounds of at most 100", until: U.bookings },
    ],
    "test/view-audit.test.ts": [
      {
        name: "audit.list filters by user, actor, operation, record and date, and paginates",
        until: U.notesScope,
      },
    ],
    "test/note-levels.test.ts": [
      // query.sql runs as the query reader, which a test schema lacks (cos_q_none).
      {
        name: "is in no bulk path, for anyone",
        until: "the foundation (part 3): the query reader in buildSchema",
      },
      // Races a write with a proxy over D1's binding (env.DB).
      {
        name: "fails a change planned from the old level whole",
        until: "the foundation (part 3): the race hook",
      },
    ],
    // Erasing scans extension text with coalesce(column, '') on a jsonb column (records/erase-subject.ts).
    "test/person-links.test.ts": [
      {
        name: "erasing a guardian leaves the child, with no guardian, and tells staff",
        until: "the records area (second pass): src/records/erase-subject.ts",
      },
    ],
    // update.* reads core_migrations, which buildSchema does not make (createClientSchema records the baseline there).
    "test/update.test.ts": [
      {
        name: "turns the kill switch on during the update and off after, even after a rollback",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "leaves the kill switch on when an admin had turned it on before",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "preflight blocks an update that would break a runtime extension, and says why (AC5)",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "applies an update for a human admin, records the run and audits it",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "rolls back only the latest successful update",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "is queued, not run, under a floor that reviews a person's destructive actions",
        until:
          "the foundation (part 3): buildSchema recording core_migrations as createClientSchema does",
      },
    ],
    // The object's document-path fields come in another order (planLevel before planTitle); cause not found.
    "test/document-field.test.ts": [
      {
        name: "shows declared paths as columns that lists filter and sort by and query.sql reads",
        until: "the extensions area: the order of a document field's path columns",
      },
    ],
    // A merge writes CAST(jsonb_agg(…) AS text) into a jsonb relation column (records/relations.ts).
    "test/duplicates-relations.test.ts": [
      {
        name: "a deal's parties, and any extension relation to people, follow a merged person",
        until: "the records area (second pass): src/records/relations.ts",
      },
    ],
  },
};
