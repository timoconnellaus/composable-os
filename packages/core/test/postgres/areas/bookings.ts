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
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erase deletes health answers and the minor mark at once, and keeps the acceptance detached",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "4: erasing a guardian clears their name and strokes on the child's acceptance and keeps the record",
        until: "the extensions area",
      },
    ],
    "test/agreement-copy.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "an acceptance erased before its copy went: never sent, and its address cleared",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erased while a crashed sender held its claim: the sender that takes it over sends nothing",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "the sender itself sends nothing for an acceptance it finds erased",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a kept acceptance after erase is the manager's",
        until: "the extensions area",
      },
    ],
    "test/agreement-desk.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erase ends a Person's open session and keeps it detached",
        until: "the extensions area",
      },
    ],
    "test/agreement-enforcement.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "an erase committed between the read and the commit fails an order's and a visit's batch",
        until: "the extensions area",
      },
    ],
    "test/agreement-erase.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "deletes health answers, the minor mark, the health notice and a buyer's unpaid acceptances at once, and keeps the rest detached",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a buyer's paid purchase nobody settled is kept detached, and can never settle to anyone after",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "what is kept is read only by a person with agreements:manage: no other staff, customer or AI",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erasing a guardian: their name, signature and account leave the child's acceptance, which is kept, and the child is due again",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a copy waiting for a person: its approval is turned down and redacted, the gatekeeper's send dropped, never sent",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a copy already sent: the gatekeeper's history line loses who it went to and what it said",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a scrub that fails stays owed, and the minute cron's copy step asks again until it is done",
        until: "the extensions area",
      },
      // person.erase fails inside the send (build/erase.ts reads jsonb as text), so the send is kept as failed.
      {
        name: "an erase that lands while the copy's send is in flight: the send's record is scrubbed after it",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "an erase while a crashed sender held the claim: the scrub comes first, and the late send is refused",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "deletes what is past the period with what sits beside it, never one on hold, one still owing a scrub, or one within the period",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a guardian who agreed for the child, and a parent's purchase settled to the child: the guardian's account, sessions, orders, erased-address list and mail are untouched",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "any number of addresses of their own is read in batches: nobody is un-erasable, none is cut",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "after the email channel moved, the old gatekeeper is scrubbed; a gone one is unreachable, admins told once, and it stays owed",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "who signed it and the note are the manager's only, and go when the guardian they may name is erased",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "every acceptance.get is audited with the acceptance and whether it was kept; kept.find records the ids it showed",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a checkout the provider confirms after the erase makes no subscription; an order paid after it is not honoured",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a value that is not a whole number purges nothing, in the host and the database alike",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erasing a child whose record holds the family address leaves the guardian's order, checkout and acceptances alone; a purchase that is nobody's with it goes",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a gone gatekeeper, before or after a live one, never stops the live one being asked",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a failing gatekeeper never stops the others, and keeps the purge's clock from starting",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "all of them done: scrubbed; the purge after 30 days gone names exactly the gatekeepers left",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a connection that needs re-authorising is not gone: owed, its own notice, and no purge clock",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erasing guardian A clears the forms that name A; guardian B's and the child's own stay",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a balance paid after the erase is never honoured: recorded late, admins told to refund it",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "the payer erased, the holder live: the checkout closes and loses the payer's address; the subscription keeps everything but that address",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "the holder erased, the payer live: the payer's checkout stays open and keeps the payer's address",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erasing the child: the copy loses the guardian's address with the child's acceptance, and the guardian's address is never the child's to erase",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "erasing the guardian: their address leaves the child's copy, which is cancelled or scrubbed; the child's acceptance stays",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "goes only once that guardian is gone, recorded as their erase, and only with the address",
        until: "the extensions area",
      },
    ],
    "test/agreements.test.ts": [
      // query.sql answers an internal error (it reads sqlite_master), not invalid_input.
      {
        name: "query.sql, and so dashboards, cannot read any agreement table, and no view names one",
        until: "the extensions area",
      },
    ],
    "test/allowance.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "a merge moves their holders' uses to the survivor; an erase removes them",
        until: "the extensions area",
      },
    ],
    "test/bookings-platform.test.ts": [
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "a person changes them; any other actor's change waits for a person",
        until: "the staffing area",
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
    "test/memberships-platform.test.ts": [
      // routine-mail/marks.ts: one INSERT … ON CONFLICT DO UPDATE names a value mark twice.
      {
        name: "refunding a paid period in full tells staff the membership keeps running",
        until: "the messaging area",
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
    "test/occupies.test.ts": [
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "generation makes a date whose room is taken with no room, kept as its own, and tells the rosterers",
        until: "the staffing area",
      },
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "makes the later date without the room rather than fail the run",
        until: "the staffing area",
      },
    ],
    "test/recurring.test.ts": [
      // routine-mail/marks.ts: one INSERT … ON CONFLICT DO UPDATE names a value mark twice.
      {
        name: "a hand edit and a series edit of the same field in one batch: the hand edit stands, in either order",
        until: "the messaging area",
      },
      // routine-mail/marks.ts: one INSERT … ON CONFLICT DO UPDATE names a value mark twice.
      {
        name: "two changes of one series in one batch, the first removing dates, both apply",
        until: "the messaging area",
      },
    ],
    "test/rooms-calendar.test.ts": [
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "generation makes a series' date on a room a confirmed use takes without its room; the use is untouched",
        until: "the staffing area",
      },
    ],
    "test/waitlist.test.ts": [
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "finding 2: erasing a booked Person hands their place to the waitlist; their kept booking hands on nothing later",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "round two, finding 1: erasing a waiter's Person takes them out of the queue; nobody is promoted for no one",
        until: "the extensions area",
      },
      // build/erase.ts: the build changes' scrub reads `c.input || …` on jsonb ("invalid input syntax for type json"), so person.erase fails.
      {
        name: "round two: the last waiter erased gives the waitlist's holds back at once",
        until: "the extensions area",
      },
    ],
  },
};
