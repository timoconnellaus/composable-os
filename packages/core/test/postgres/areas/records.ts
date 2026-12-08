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
  minors: "the bookings area: agreements/people.ts's INSERT OR IGNORE into core_agreement_minor",
  keyOrder: "the foundation, part 3: an extension's definitions as json (key order kept)",
  queryCatalogue: "the foundation, part 3: operations/query.ts on sqlite_master",
  race: "the foundation, part 3: a race hook for tests (no env.DB on Postgres)",
} as const;

export const area: PostgresArea = {
  files: [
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
    "test/record-tabs.test.ts",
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
    "test/view-audit.test.ts",
    "test/views.test.ts",
  ],
  knownFailures: {
    // Rostering's rosterers read the manifest with json_extract (staffing/rosterers.ts).
    "test/cascades-widened.test.ts": [
      {
        name: "in one batch, with tickets sold from the pool, freeing the crew's time",
        until: U.staffing,
      },
      { name: "by the host, an import, and a timed move", until: U.staffing },
      {
        name: "leaves a follower in the Trash where it is, and it does not stop the move",
        until: U.staffing,
      },
      { name: "is refused, and claims nobody's time", until: U.staffing },
      {
        name: "fails whole when the parent moves under it, whichever is planned first",
        until: U.staffing,
      },
      {
        name: "fails the move whole, for a child of the same extension and of another",
        until: U.staffing,
      },
      {
        name: "an event put on sale whose set-up's person is on another shift then moves nothing",
        until: U.staffing,
      },
      {
        name: "each follower costs at most FOLLOWER_QUERIES_MAX queries, so a move at the limit fits D1's 1,000",
        until: U.staffing,
      },
      { name: "counts every following object towards one limit", until: U.staffing },
      {
        name: "one tick of timed moves shares one budget: what does not fit moves next tick",
        until: U.staffing,
      },
    ],
    "test/document-field.test.ts": [
      {
        name: "shows declared paths as columns that lists filter and sort by and query.sql reads",
        until: U.keyOrder,
      },
    ],
    "test/duplicates-relations.test.ts": [
      {
        name: "a deal's parties, and any extension relation to people, follow a merged person",
        until: U.minors,
      },
    ],
    "test/note-levels.test.ts": [
      { name: "is in no bulk path, for anyone", until: U.queryCatalogue },
      { name: "fails a change planned from the old level whole", until: U.race },
    ],
    "test/person-links.test.ts": [
      {
        name: "a merge re-points links to the survivor, drops a self-link and ends a duplicate",
        until: U.minors,
      },
      {
        name: "a merge never makes a two-way link: the moved link ends when its other way round is live",
        until: U.minors,
      },
      {
        name: "a person approving a merge after a link was made gets a conflict, not the link moved",
        until: U.minors,
      },
      {
        name: "a merge that moves a live link needs people:link: a member is refused, an admin is not",
        until: U.minors,
      },
      {
        name: "erasing a guardian leaves the child, with no guardian, and tells staff",
        until: U.buildErase,
      },
    ],
    "test/s89-5-parties.test.ts": [
      {
        name: "given two people on a job (the survivor as tenant; the other as tenant and landlord), when they are merged, then the survivor is on it as tenant and landlord, once each, and the merged-away person is on nothing",
        until: U.minors,
      },
      {
        name: "given a person and an organisation on a job, when an admin erases each, then their parties go with them and the job's other parties stay",
        until: U.buildErase,
      },
    ],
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
      // EXPLAIN QUERY PLAN and D1's rows_written on env.DB.
      {
        name: "is looked up through migration 0955's index, and writing an address costs no more for it",
        until: U.meter,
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
    ],
    "test/note-kinds.test.ts": [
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
  },
};
