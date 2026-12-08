// The records area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

/** What each known failure waits on: the first statement it fails on is another area's or step's. */
const U = {
  meter: "the cost tests' rewrite: D1's query plan and rows_written have no Postgres twin",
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
    "test/duplicates-rows-read.test.ts",
    "test/duplicates.test.ts",
    "test/erase-assistant.test.ts",
    "test/erase-rows-read.test.ts",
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
    "test/record-views.test.ts",
    "test/record.test.ts",
    "test/relative-week.test.ts",
    "test/restricted-fields.test.ts",
    "test/restricted-permissions.test.ts",
    "test/rich-text.test.ts",
    "test/s89-5-parties.test.ts",
    "test/sdk-core-fields.test.ts",
    "test/search.test.ts",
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
    "test/folded-address.test.ts": [
      // EXPLAIN QUERY PLAN and D1's rows_written on env.DB.
      {
        name: "is looked up through migration 0955's index, and writing an address costs no more for it",
        until: U.meter,
      },
    ],
    // update.* reads core_migrations, which buildSchema does not make (createClientSchema records the baseline there).
    "test/update.test.ts": [
      {
        name: "turns the kill switch on during the update and off after, even after a rollback",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "leaves the kill switch on when an admin had turned it on before",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "preflight blocks an update that would break a runtime extension, and says why (AC5)",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "applies an update for a human admin, records the run and audits it",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "rolls back only the latest successful update",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
      {
        name: "is queued, not run, under a floor that reviews a person's destructive actions",
        until: "the foundation: buildSchema recording core_migrations as createClientSchema does",
      },
    ],
  },
};
