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
    "test/http-isolation.test.ts",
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
    "test/screen-versions.test.ts",
    "test/screens.test.ts",
    "test/sql-keywords.test.ts",
    "test/stage-host-facts.test.ts",
    "test/stage-unnamed.test.ts",
    "test/stream-creator.test.ts",
    "test/video.test.ts",
  ],
  knownFailures: {
    // The preview copy is a D1 database (env.DRAFT_COPY; fillCopy and sql-export's emptyDatabase
    // are D1's).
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
    // Erase reaches agreements/people.ts, which reads core_agreement_desk_session.dependant_ids
    // with json_each and json_group_array.
    "test/build.test.ts": [
      { name: "redacts a change that names the erased person", until: "the bookings area" },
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
    // staffing/rosterers.ts reads the manifest with json_extract.
    "test/extension-ui.test.ts": [
      { name: "returns defaults, validates types and keeps values", until: "the staffing area" },
    ],
    // Erase's search of an x_* table fails 'invalid input syntax for type json' (records'
    // erase-subject search over the pack's columns).
    "test/http-idempotency.test.ts": [
      {
        name: "erasing a person removes their stored replies, and any other reply that names them",
        until: "the records area",
      },
    ],
    // Erase and merge reach agreements/people.ts: json_each over a jsonb column, INSERT OR IGNORE
    // INTO core_agreement_minor.
    "test/measures.test.ts": [
      { name: "erase deletes the Person's tallies and answers", until: "the bookings area" },
      {
        name: "merge adds the tallies and keeps the later answer, and counts nothing twice",
        until: "the bookings area",
      },
    ],
    // operations/record.ts calls mineWhere without the handle (its fifth argument), so record.list
    // keeps SQLite's julianday over the timestamptz columns.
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
      {
        name: "a new record naming another's job, or one that does not exist, is not found alike",
        until: "the records area",
      },
    ],
    // Runs query SQL: the test schema has no query reader role (cos_q_*).
    "test/reconciler.test.ts": [
      {
        name: "regenerates rec_* views with every extension's columns and formulas",
        until: "the foundation's query reader in buildSchema",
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
  },
};
