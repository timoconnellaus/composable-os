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
    "test/content.test.ts",
    "test/dashboards-business-day.test.ts",
    "test/extension-requires.test.ts",
    "test/extension-ui.test.ts",
    "test/extension-unnamed.test.ts",
    "test/http-idempotency.test.ts",
    "test/http-surface.test.ts",
    "test/http-tokens.test.ts",
    "test/leads-install.test.ts",
    "test/measures.test.ts",
    "test/media.test.ts",
    "test/pack-role-mine.test.ts",
    "test/pack-roles-by-key.test.ts",
    "test/pack-tiers.test.ts",
    "test/presets.test.ts",
    "test/product-label.test.ts",
    "test/reconciler.test.ts",
    "test/registry-unreachable.test.ts",
    "test/registry.test.ts",
    "test/s81-6.test.ts",
    "test/s89-4.test.ts",
    "test/screens.test.ts",
    "test/sql-keywords.test.ts",
    "test/stage-host-facts.test.ts",
    "test/stage-unnamed.test.ts",
    "test/video.test.ts",
  ],
  knownFailures: {
    // The preview copy is a D1 database (env.DRAFT_COPY; fillCopy, emptyDatabase are D1's).
    "test/build-preview-copy.test.ts": [
      {
        name: "fills the copy when opened, with its sample viewers, and answers a ticket for each viewer",
        until: "stage 67 step 11: the builder's preview copy",
      },
      {
        name: "applies each change to the copy as it is made, and Undo rebuilds the copy without it",
        until: "stage 67 step 11: the builder's preview copy",
      },
      {
        name: "Refresh fills a new copy from live and replays the draft and its sample rows",
        until: "stage 67 step 11: the builder's preview copy",
      },
      {
        name: "makes sample rows on the copy only; Publish replays on a fresh copy before live and never publishes them",
        until: "stage 67 step 11: the builder's preview copy",
      },
      {
        name: "Discard throws the copy away with the draft",
        until: "stage 67 step 11: the builder's preview copy",
      },
    ],
    // The preview viewers are written to the copy's D1 binding (build/preview.ts takes a
    // D1Database).
    "test/build-preview.test.ts": [
      {
        name: "are a sample staff member and a sample customer, made once",
        until: "stage 67 step 11: the builder's preview copy",
      },
    ],
    // Erase's search of pending actions (records/erase-subject.ts mentionsSql) is SQLite's: instr,
    // a jsonb joined as text.
    "test/build.test.ts": [
      { name: "redacts a change that names the erased person", until: "the records area" },
    ],
    // Public reads order and match by COLLATE NOCASE (list.ts); records/publish.ts writes `current
    // = 0/1`.
    "test/content.test.ts": [
      {
        name: "editing a published post's working copy changes nothing the public reads until it is published again",
        until: "the records area",
      },
      {
        name: "draft, scheduled, published at the set time by the cron, unpublished: each public read matches",
        until: "the records area",
      },
      {
        name: "scheduling and unpublishing are a person's with the publish permission; a schedule is in the future",
        until: "the records area",
      },
      {
        name: "every publish keeps its version; comparing and restoring change the working copy only",
        until: "the records area",
      },
      {
        name: "a draft, an unpublished record, an unknown slug and a non-publishable object answer alike",
        until: "the records area",
      },
      {
        name: "are unique among live records, redirect when changed, and are free again after a delete",
        until: "the records area",
      },
      {
        name: "serves a public read from the cache, and after a publish the next read is the new version",
        until: "the records area",
      },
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
    // list.ts orders by COLLATE NOCASE (records); staffing/rosterers.ts uses json_extract
    // (staffing).
    "test/extension-ui.test.ts": [
      {
        name: "lists the tabs and panels for a record page as validated view specs",
        until: "the records area",
      },
      { name: "returns defaults, validates types and keeps values", until: "the staffing area" },
    ],
    // record.list orders by COLLATE NOCASE (list.ts); erase matches customer emails with instr
    // (visibility/guardians.ts).
    "test/http-idempotency.test.ts": [
      { name: "a read needs none", until: "the records area" },
      {
        name: "erasing a person removes their stored replies, and any other reply that names them",
        until: "the outside area",
      },
    ],
    // customer.disable reads the customer with SQLite's json_object (operations/customer.ts).
    "test/http-tokens.test.ts": [
      { name: "disabling a customer ends their device sessions", until: "the outside area" },
    ],
    // records/transitions.ts writes `column IS ?`; erase's pending-action search
    // (records/erase-subject.ts) and merge's `NOT IN (SELECT NULL WHERE 0)` are SQLite's.
    "test/measures.test.ts": [
      {
        name: "a tick adds one on the business's day in the write's batch; one taken back takes it off",
        until: "the records area",
      },
      { name: "taking off with nothing counted writes nothing", until: "the records area" },
      {
        name: "a tick made a day late counts on the session's day, and taken back comes off that day",
        until: "the records area",
      },
      { name: "erase deletes the Person's tallies and answers", until: "the records area" },
      {
        name: "merge adds the tallies and keeps the later answer, and counts nothing twice",
        until: "the records area",
      },
    ],
    // records/publish.ts writes INSERT OR IGNORE INTO core_published_media.
    "test/media.test.ts": [
      {
        name: "staff are served any live picture; the public only one a published record shows",
        until: "the records area",
      },
      {
        name: "the route uploads for staff, streams to whoever media.serve allows, and refuses the rest",
        until: "the records area",
      },
      {
        name: "a picture only in a field the public does not read is not theirs, though it is published",
        until: "the records area",
      },
      {
        name: "a picture whose first twenty uses are not public, and a later one is, is served",
        until: "the records area",
      },
      { name: "migration 0500's backfill finds what publishing writes", until: "the records area" },
    ],
    // records/transitions.ts writes `column IS ?`; operations/record.ts calls mineWhere without the
    // handle, so the list keeps julianday.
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
    // staffing/rosterers.ts reads the manifest with json_extract.
    "test/s89-4.test.ts": [
      {
        name: "installs, and a crew place takes its visit's start and end",
        until: "the staffing area",
      },
      { name: "refuses a crew member booked in two places at once", until: "the staffing area" },
      {
        name: "books the same crew member on visits that do not overlap",
        until: "the staffing area",
      },
    ],
    // A filter compares with COLLATE NOCASE (filter.ts).
    "test/sql-keywords.test.ts": [
      { name: "creates, reads, filters, sorts and updates", until: "the records area" },
    ],
    // operations/import-records.ts writes json_each lists by hand; records/transitions.ts writes
    // `column IS ?`.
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
    // records/publish.ts writes INSERT OR IGNORE INTO core_published_media.
    "test/video.test.ts": [
      {
        name: "the public: a published trailer plays for anyone; a staff-only field's video, a draft's and a made-up id are the one not-found",
        until: "the records area",
      },
    ],
  },
};
