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
    // Erase's search of an x_* table fails 'invalid input syntax for type json' (records'
    // erase-subject search over the pack's columns).
    "test/http-idempotency.test.ts": [
      {
        name: "erasing a person removes their stored replies, and any other reply that names them",
        until: "the records area",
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
  },
};
