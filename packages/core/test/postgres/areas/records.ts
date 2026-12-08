// The records area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

/** What each known failure waits on: the first statement it fails on is another area's or step's. */
const U = {
  meter: "the cost tests' rewrite: D1's query plan and rows_written have no Postgres twin",
  related: "the extensions area: extensions/schema.ts's json_each(r2.<column>) related filter",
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
    "test/document-field.test.ts": [
      {
        name: "shows declared paths as columns that lists filter and sort by and query.sql reads",
        until: U.keyOrder,
      },
    ],
    "test/note-levels.test.ts": [
      { name: "is in no bulk path, for anyone", until: U.queryCatalogue },
      { name: "fails a change planned from the old level whole", until: U.race },
    ],
    "test/folded-address.test.ts": [
      // EXPLAIN QUERY PLAN and D1's rows_written on env.DB.
      {
        name: "is looked up through migration 0955's index, and writing an address costs no more for it",
        until: U.meter,
      },
    ],
    "test/record.test.ts": [{ name: "stores every type and reads it back", until: U.related }],
  },
};
