// The bookings area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/agreement-acceptances.test.ts",
    "test/agreement-desk.test.ts",
    "test/agreement-due-bound.test.ts",
    "test/agreement-list-bound.test.ts",
    "test/agreement-signature-pad.test.ts",
    "test/agreements.test.ts",
    "test/capacity.test.ts",
    "test/checklist-chunks.test.ts",
    "test/live.test.ts",
    "test/holds-and-relocate.test.ts",
    "test/locations.test.ts",
    "test/occupies.test.ts",
    "test/places.test.ts",
    "test/rooms-calendar.test.ts",
  ],
  knownFailures: {
    "test/agreement-acceptances.test.ts": [
      // query.sql, as in agreements.test.ts.
      {
        name: "no bulk path reaches them: query.sql, views, search, export, summaries, the audit",
        until: "the extensions area",
      },
      // records/erase.ts: instr(lower(p.input || …)) on jsonb.
      {
        name: "erase deletes health answers and the minor mark at once, and keeps the acceptance detached",
        until: "the records area",
      },
      // records/erase.ts, as above.
      {
        name: "4: erasing a guardian clears their name and strokes on the child's acceptance and keeps the record",
        until: "the records area",
      },
      // visibility/notes.ts: NOT IN (SELECT NULL WHERE 0).
      {
        name: "merge moves acceptances to the survivor and keeps the minor mark",
        until: "the outside area",
      },
      // visibility/notes.ts, as above.
      {
        name: "3: becoming a minor, a link starting or ending, the Trash and a merge each fail a guard taken before",
        until: "the outside area",
      },
      // operations/notification.ts: INDEXED BY and human_only = 0.
      {
        name: "1: a health notice names no Person, so an AI reading notifications learns nobody",
        until: "the messaging area",
      },
      // operations/notification.ts, as above.
      {
        name: "1b, 3: an AI acting for a recipient sees no health notice at all, and no audited health read",
        until: "the messaging area",
      },
    ],
    "test/agreement-desk.test.ts": [
      // instr("email", '+') in the customers' erase SQL.
      {
        name: "erase ends a Person's open session and keeps it detached",
        until: "the outside area",
      },
      // Meters D1's own binding (a Proxy of env.DB).
      {
        name: "documents and accept read a bounded number of statements, whatever the family",
        until: "the foundation's statement meter",
      },
    ],
    "test/agreements.test.ts": [
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input and gets {}: the approved draft save fails.
      {
        name: "the assistant writes the working copy through the gate; its dry run changes nothing",
        until: "the platform area",
      },
      // query.sql answers an internal "relation …" error, not invalid_input.
      {
        name: "query.sql, and so dashboards, cannot read any agreement table, and no view names one",
        until: "the extensions area",
      },
    ],
    "test/locations.test.ts": [
      // Runs migration 1390 again from D1's migrations; the Postgres run has none.
      {
        name: "runs again without change",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // The same: migration 1390 run again.
      {
        name: "is named after the organisation, in its zone, when the host already has them",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // The same: migration 1390 run again.
      {
        name: "is named the fallback on a host with no name yet, or a blank one",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input, falls back to {}: the approved create fails 'name: expected string'.
      { name: "an AI's new location or change waits for a person", until: "the platform area" },
      // list.ts orders a text field by `COLLATE NOCASE` (public.list).
      {
        name: "a public open location's name, short name, address and zone; nothing of the others",
        until: "the records area",
      },
    ],
    "test/occupies.test.ts": [
      // records/transitions.ts: `state IS ?` (Postgres has IS NOT DISTINCT FROM).
      {
        name: "claims nothing for a cancelled or trashed class; a restore into a taken time is refused",
        until: "the records area",
      },
      // records/transitions.ts, as above.
      {
        name: "is refused while two records still to come overlap in it; a past clash does not stop it",
        until: "the records area",
      },
      // record.list orders a text field by `COLLATE NOCASE`.
      {
        name: "generation makes a date whose room is taken with no room, kept as its own, and tells the rosterers",
        until: "the records area",
      },
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing'), so the series' run fails.
      {
        name: "makes the later date without the room rather than fail the run",
        until: "the staffing area",
      },
    ],
    "test/rooms-calendar.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "lists every kind of claim with provisional marked, its title, its margins, and no names or money",
        until: "the records area",
      },
      // records/transitions.ts, as above.
      {
        name: "counts set-up: a use 18:00 to 22:00 with 30 minutes' set-up clashes with a class to 17:45, not one to 17:30",
        until: "the records area",
      },
      // records/transitions.ts, as above.
      {
        name: "generation makes a series' date on a room a confirmed use takes without its room; the use is untouched",
        until: "the records area",
      },
    ],
  },
};
