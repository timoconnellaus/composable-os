// The bookings area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/acknowledge-notices.test.ts",
    "test/acknowledgements.test.ts",
    "test/agreement-acceptances.test.ts",
    "test/agreement-copy.test.ts",
    "test/agreement-desk.test.ts",
    "test/agreement-due-bound.test.ts",
    "test/agreement-enforcement-review.test.ts",
    "test/agreement-enforcement.test.ts",
    "test/agreement-erase.test.ts",
    "test/agreement-list-bound.test.ts",
    "test/agreement-signature-pad.test.ts",
    "test/agreements.test.ts",
    "test/allowance.test.ts",
    "test/attendance-platform.test.ts",
    "test/bookings-platform.test.ts",
    "test/capacity-behaviour.test.ts",
    "test/capacity.test.ts",
    "test/checklist-chunks.test.ts",
    "test/holds-and-relocate.test.ts",
    "test/live.test.ts",
    "test/located.test.ts",
    "test/locations.test.ts",
    "test/memberships-platform.test.ts",
    "test/moments.test.ts",
    "test/occupies-cost.test.ts",
    "test/occupies.test.ts",
    "test/places.test.ts",
    "test/recurring-interval.test.ts",
    "test/recurring.test.ts",
    "test/rooms-calendar.test.ts",
    "test/waitlist.test.ts",
  ],
  knownFailures: {
    "test/acknowledgements.test.ts": [
      // records/acknowledge.ts compares who must read by JSON.stringify, and jsonb keeps keys in its own order, so an unchanged value reads as a change.
      {
        name: "is changed by a person; once published, by one who manages; never by an AI",
        until: "the records area",
      },
    ],
    "test/agreement-acceptances.test.ts": [
      // query.sql answers an internal error (it reads sqlite_master), not invalid_input.
      {
        name: "no bulk path reaches them: query.sql, views, search, export, summaries, the audit",
        until: "the extensions area",
      },
    ],
    "test/agreement-erase.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a buyer's paid purchase nobody settled is kept detached, and can never settle to anyone after",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "deletes what is past the period with what sits beside it, never one on hold, one still owing a scrub, or one within the period",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "every acceptance.get is audited with the acceptance and whether it was kept; kept.find records the ids it showed",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "all of them done: scrubbed; the purge after 30 days gone names exactly the gatekeepers left",
        until: "the extensions area",
      },
    ],
    "test/capacity-behaviour.test.ts": [
      // query.sql answers an internal error (it reads sqlite_master), not invalid_input.
      {
        name: "rec_capacity and rec_capacity_claim can be queried",
        until: "the extensions area",
      },
    ],
    "test/locations.test.ts": [
      // Runs migration 1390 again from D1's migrations; the Postgres run has none.
      {
        name: "runs again without change",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // Runs migration 1390 again from D1's migrations; the Postgres run has none.
      {
        name: "is named after the organisation, in its zone, when the host already has them",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
      // Runs migration 1390 again from D1's migrations; the Postgres run has none.
      {
        name: "is named the fallback on a host with no name yet, or a blank one",
        until: "stage 67 step 10: Postgres's migrations (env.TEST_MIGRATIONS is D1's)",
      },
    ],
    "test/moments.test.ts": [
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type.
      {
        name: "is due from its moment for the look-back, and not before or after",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type.
      {
        name: "is a length of time across a clock change, in a zone with a half-hour offset too",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type.
      {
        name: "ignores a record in the Trash",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type.
      {
        name: "checks the conditions and leaves out records already run, in the query itself",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type.
      {
        name: "finds the due ones among many records not due",
        until: "the messaging area",
      },
    ],
  },
};
