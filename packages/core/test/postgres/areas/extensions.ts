// The extensions area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/build-monthly-limit.test.ts",
    "test/build-preview-copy.test.ts",
    "test/build-preview.test.ts",
    "test/build.test.ts",
    "test/dashboards-business-day.test.ts",
    "test/extension-requires.test.ts",
    "test/extension-ui.test.ts",
    "test/extension-unnamed.test.ts",
    "test/http-tokens.test.ts",
    "test/measures.test.ts",
    "test/pack-role-mine.test.ts",
    "test/pack-roles-by-key.test.ts",
    "test/pack-tiers.test.ts",
    "test/presets.test.ts",
    "test/product-label.test.ts",
    "test/reconciler.test.ts",
    "test/registry-unreachable.test.ts",
    "test/registry.test.ts",
    "test/s81-6.test.ts",
    "test/screens.test.ts",
    "test/stage-host-facts.test.ts",
    "test/stage-unnamed.test.ts",
  ],
  knownFailures: {
    // The preview copy is a second D1 (env.DRAFT_COPY, fillCopy, emptyDatabase).
    "test/build-preview-copy.test.ts": [
      {
        name: "fills the copy when opened, with its sample viewers, and answers a ticket for each viewer",
        until: "the foundation's second client's schema",
      },
      {
        name: "applies each change to the copy as it is made, and Undo rebuilds the copy without it",
        until: "the foundation's second client's schema",
      },
      {
        name: "Refresh fills a new copy from live and replays the draft and its sample rows",
        until: "the foundation's second client's schema",
      },
      {
        name: "makes sample rows on the copy only; Publish replays on a fresh copy before live and never publishes them",
        until: "the foundation's second client's schema",
      },
      {
        name: "Discard throws the copy away with the draft",
        until: "the foundation's second client's schema",
      },
    ],
    // Passes env.DB to the preview viewers; the Postgres run has no D1 binding.
    "test/build-preview.test.ts": [
      {
        name: "are a sample staff member and a sample customer, made once",
        until: "the foundation's second client's schema",
      },
    ],
    // Erase's search of pending actions (records/erase-subject.ts mentionsSql) is SQLite's: instr, a jsonb joined as text.
    "test/build.test.ts": [
      { name: "redacts a change that names the erased person", until: "the records area" },
    ],
    // Runs query SQL: the test schema has no query reader role (cos_q_*).
    "test/dashboards-business-day.test.ts": [
      {
        name: "counts from local midnight, and compares with the local yesterday",
        until: "the foundation's query reader in buildSchema",
      },
      {
        name: "counted the UTC day before the fix (no zone set)",
        until: "the foundation's query reader in buildSchema",
      },
      {
        name: "never serves a result cached under another zone",
        until: "the foundation's query reader in buildSchema",
      },
    ],
    // list.ts orders by COLLATE NOCASE (records); staffing/rosterers.ts uses json_extract (staffing).
    "test/extension-ui.test.ts": [
      {
        name: "lists the tabs and panels for a record page as validated view specs",
        until: "the records area",
      },
      { name: "returns defaults, validates types and keeps values", until: "the staffing area" },
    ],
    // customer.disable reads the customer with SQLite's json_object (operations/customer.ts).
    "test/http-tokens.test.ts": [
      { name: "disabling a customer ends their device sessions", until: "the outside area" },
    ],
    // journeys/signals.ts json_extract over json_each, journeys/measures.ts JSON.parse of the zone setting.
    "test/measures.test.ts": [
      {
        name: "a tick adds one on the business's day in the write's batch; one taken back takes it off",
        until: "the messaging area",
      },
      {
        name: "a tick made a day late counts on the session's day, and taken back comes off that day",
        until: "the messaging area",
      },
      { name: "taking off with nothing counted writes nothing", until: "the messaging area" },
      {
        name: "a bulk write is marked, and costs one tally statement however many records it writes",
        until: "the messaging area",
      },
      { name: "a signal no longer counted loses its tallies", until: "the messaging area" },
      {
        name: "a bulk import of past attendance spreads over its sessions' days, in one statement",
        until: "the messaging area",
      },
      {
        name: "a signal with no day counts on the invocation's clock, a carried one included",
        until: "the messaging area",
      },
      { name: "erase deletes the Person's tallies and answers", until: "the messaging area" },
      {
        name: "merge adds the tallies and keeps the later answer, and counts nothing twice",
        until: "the messaging area",
      },
    ],
    // records/transitions.ts writes `column IS ?`; operations/record.ts calls mineWhere without the handle, so the list keeps julianday.
    "test/pack-role-mine.test.ts": [
      {
        name: "follows the records on the next call: a place cancelled, a visit in the Trash",
        until: "the records area",
      },
      {
        name: "the assistant, an MCP client or an automation moving a place's times or state waits",
        until: "the records area",
      },
      {
        name: "lists only the jobs, visits and places of its own live places within the window",
        until: "the records area",
      },
      { name: "a filter, a page or a projection cannot reach past it", until: "the records area" },
      {
        name: "changes only what it reaches, and never what decides the reach",
        until: "the records area",
      },
      {
        name: "creates no limited record and no record naming someone, but others",
        until: "the records area",
      },
    ],
    // record.list orders by COLLATE NOCASE (list.ts).
    "test/reconciler.test.ts": [
      { name: "adds an object: table, view, registry and records", until: "the records area" },
      {
        name: "adds fields to organisation in a side table joined into rec_organisation",
        until: "the records area",
      },
      {
        name: "regenerates rec_* views with every extension's columns and formulas",
        until: "the records area",
      },
    ],
    // Meters env.DB with a Proxy.
    "test/screens.test.ts": [
      {
        name: "reads two statements, whatever is installed (criterion 13)",
        until: "the foundation's statement meter",
      },
    ],
    // operations/import-records.ts writes json_each lists by hand; records/transitions.ts writes `column IS ?`.
    "test/stage-host-facts.test.ts": [
      { name: "is refused to an import", until: "the records area" },
      {
        name: "lets the extension's own code set the fact only from a tool a person calls",
        until: "the records area",
      },
      {
        name: "is open to staff once the host has set the fact, and the fact cannot then be emptied",
        until: "the records area",
      },
      {
        name: "is made by platform code that sets the fact in the act's own write",
        until: "the records area",
      },
    ],
  },
};
