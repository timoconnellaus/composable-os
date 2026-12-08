// The bookings area's test files on Postgres (stage 67 step 5). Only this area's session edits
// this file; its source, failing files and their causes are in docs/stages/67-step-5-worklist.md,
// and ./README.md says how a file joins.
import type { PostgresArea } from "./area.ts";

export const area: PostgresArea = {
  files: [
    "test/acknowledge-notices.test.ts",
    "test/acknowledgements.test.ts",
    "test/agreement-acceptances.test.ts",
    "test/agreement-desk.test.ts",
    "test/agreement-due-bound.test.ts",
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
    "test/recurring-interval.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "every 3 months on the 1st at 09:00: each once to the horizon, a late one leaves the next on its date, a moved one is never moved back",
        until: "the records area",
      },
    ],
    "test/moments.test.ts": [
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type ("could not determine data type of parameter $4").
      {
        name: "is due from its moment for the look-back, and not before or after",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type ("could not determine data type of parameter $4").
      {
        name: "is a length of time across a clock change, in a zone with a half-hour offset too",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type ("could not determine data type of parameter $4").
      {
        name: "ignores a record in the Trash",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type ("could not determine data type of parameter $4").
      {
        name: "checks the conditions and leaves out records already run, in the query itself",
        until: "the messaging area",
      },
      // automations/moments.ts (recordsAtMoment): a bound value Postgres cannot type ("could not determine data type of parameter $4").
      {
        name: "finds the due ones among many records not due",
        until: "the messaging area",
      },
      // records/windows.ts JSON.parses core_settings' jsonb value.
      {
        name: "reads the related record's number, else the setting; with neither, nothing is due",
        until: "the records area",
      },
    ],
    "test/waitlist.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "is the waitlist's: nobody booking directly takes it; the first waiter is moved in",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "goes back to everyone when the last waiter leaves",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "with nobody waiting is free at once",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "held when the cut-off comes is given back to everyone; the waiter stays waiting",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "goes to whoever books first",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?` fails the cancel.
      {
        name: "a cancel, a direct booking and two promotions at once: the class at its places, no place lost",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "two promotions of one waiter at once: one moves them in, the other finds nothing",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "promote, pass over and release are the host's (the minute cron), never a person's or a pack's",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a join whose class came free before it commits is refused by the database (the full guard)",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "finding 1: under an approval floor the host step still promotes; a deny is counted, never silent",
        until: "the records area",
      },
      // outside/erase.ts: instr() in the customers' erase.
      {
        name: "finding 2: erasing a booked Person hands their place to the waitlist; their kept booking hands on nothing later",
        until: "the outside area",
      },
      // outside/erase.ts: instr() in the customers' erase.
      {
        name: "round two, finding 1: erasing a waiter's Person takes them out of the queue; nobody is promoted for no one",
        until: "the outside area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "round two: the last waiter erased gives the waitlist's holds back at once",
        until: "the records area",
      },
    ],
    "test/recurring.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "never overwrites or re-makes a class edited or cancelled by hand; a change reaches the rest",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a closure cancels the classes inside it, and nothing is made on its dates",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "asks for the count before moving or cancelling them, and keeps places at what is taken",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "refuses up front, with the reason, a change that would cancel a class the host cannot cancel",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a closure that cancels booked classes needs the count, from a person; renaming it cancels nothing",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a class detached under the old rule stays detached on upgrade, and follows only when asked",
        until: "the records area",
      },
      // routine-mail/marks.ts: one INSERT … ON CONFLICT DO UPDATE names a value mark twice.
      {
        name: "a hand edit and a series edit of the same field in one batch: the hand edit stands, in either order",
        until: "the messaging area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "two people editing different classes of one series at once both succeed",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "reattaching leaves no exception on a field equal to the series', and refuses a state changed by hand",
        until: "the records area",
      },
      // routine-mail/marks.ts: one INSERT … ON CONFLICT DO UPDATE names a value mark twice.
      {
        name: "two changes of one series in one batch, the first removing dates, both apply",
        until: "the messaging area",
      },
    ],
    "test/attendance-platform.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "binds a person on the staff: a name is ticked from an hour before the class, and any time after",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "after the moment, the host makes the still-booked no-shows, only where someone was marked",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "its step is the host's: refused from any origin but the system's, and to a moved record",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a booking set aside cannot come back on a cancelled class, for staff or the host",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?` fails one record more than the test sets up to fail.
      {
        name: "a front of failures never starves the records behind it",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?` fails one record more than the test sets up to fail.
      {
        name: "a rule whose records keep failing cannot take every tick from the rules after it",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?` (an internal error, not the refusal).
      {
        name: "a cancel that commits first fails the booking planned before it (the class moved)",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?` fails one record more than the test sets up to fail.
      {
        name: "a booking that commits first fails the cancel planned before it (the counter moved)",
        until: "the records area",
      },
    ],
    "test/bookings-platform.test.ts": [
      // records/windows.ts JSON.parses core_settings' jsonb value.
      {
        name: "an empty one is the setting's stored value, else its default",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "refuses a customer's create for a staff-only type or a class that is not scheduled; staff may",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "in the class's batch: places released, uses given back",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "at most FOLLOWER_QUERIES_MAX queries each: FOLLOWERS_MAX of them fit in one D1 invocation",
        until: "the records area",
      },
      // records/windows.ts JSON.parses core_settings' jsonb value.
      {
        name: "the assistant, MCP, an automation and extension code get the late cancel; a person does not",
        until: "the records area",
      },
      // operations/extension-ui.ts JSON.parses core_settings' jsonb value.
      {
        name: "a person changes them; any other actor's change waits for a person",
        until: "the extensions area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "enters booked spending nothing, and the mark cannot change while it is booked",
        until: "the records area",
      },
    ],
    "test/acknowledgements.test.ts": [
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "the first version always asks; later ones must say",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a small fix keeps confirmations; a read-again version asks everyone again",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a scheduled read-again version asks nobody until it goes live",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is the person's own, once, for the current version",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is a row nobody changes or deletes, host code included",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is everyone, or roles, pack roles and grants, on the day, losing no confirmation",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is changed by a person; once published, by one who manages; never by an AI",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "lists exactly who must read, who confirmed and when, and who has not",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a cleaner reads their own list and confirms, and is refused everything else",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "shows its suggestion, and the approver chooses",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a confirmation is never rewritten, not even by INSERT OR REPLACE (finding 3)",
        until: "the records area",
      },
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "only a person-only tool of the shipped pack that owns the object acts for the person (finding 2)",
        until: "the staffing area",
      },
      // staffing/rosterers.ts: json_extract(manifest, '$.staffing').
      {
        name: "an account holding a pack role manages nothing, whatever it is granted (finding 7)",
        until: "the staffing area",
      },
    ],
    "test/acknowledge-notices.test.ts": [
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is empty until published, then the publish plus the review period",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "tells exactly who must read a version that asks, and nobody for a small fix",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a scheduled read-again version tells nobody until it goes live",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "the review period of a published record is a manager's, never an AI's",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "welcome once, remind once a week after they were told, tell the owner from the first week",
        until: "the records area",
      },
      // records/publish.ts: `current = 1` on a boolean, so no notice is written.
      {
        name: "every notice is the person's only: the assistant acting for them lists and counts none (M1)",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "someone new in must read for an old version is asked first, then reminded (F4)",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "a large day is written a few hundred at a time over several runs, each notice once (M2)",
        until: "the records area",
      },
      // records/acknowledge-notices.ts: json_each(?) on Postgres.
      {
        name: "runs once a local day: the same day again writes nothing",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is a person's to set, and once published only a manager's; never the assistant's",
        until: "the records area",
      },
      // records/publish.ts: `current = 0` / `current = 1` on a boolean.
      {
        name: "is refused to another extension's call and to an automation",
        until: "the records area",
      },
    ],
    "test/allowance.test.ts": [
      // records/transitions.ts: `state IS ?`.
      {
        name: "3 a week: a fourth in the week is refused, for every actor; the next week spends; a return frees one; a late cancel keeps it",
        until: "the records area",
      },
      // record.list orders a text field by `COLLATE NOCASE`.
      {
        name: "20 spends at once for 5 uses: exactly 5 visits are made, and nothing of the others",
        until: "the records area",
      },
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input and gets {}.
      {
        name: "the dry run refuses at once and queues nothing; one that fits is queued and may be refused when approved",
        until: "the platform area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a waiting visit spends nothing; it spends when booked, and gives back when cancelled",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "ended before the class, not valid yet, paused, void, someone else's, in the Trash",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a paused membership is passed over for a pass; with nothing else it says why",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "in one batch: the old visit is moved and gives its use back, the new one spends from the same holder",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a visit holding a use cannot go to the Trash until it gives it back",
        until: "the records area",
      },
      // visibility/notes.ts: NOT IN (SELECT NULL WHERE 0).
      {
        name: "a merge moves their holders' uses to the survivor; an erase removes them",
        until: "the outside area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "5 spent on a pass lowered to 2: giving back 2 lets none be spent until it is under 2",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "refused while it holds one; allowed once given back",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "a changed declaration re-derives every holder's terms at reconcile",
        until: "the records area",
      },
      // records/transitions.ts: `state IS ?`.
      {
        name: "is checked then, and is the one spent when the visit is booked",
        until: "the records area",
      },
      // outside/erase.ts: json_each(?) on Postgres.
      {
        name: "a Person in the Trash spends nothing; purged, their allowance rows go",
        until: "the outside area",
      },
    ],
    "test/capacity-behaviour.test.ts": [
      // record.list orders a text field by `COLLATE NOCASE`.
      {
        name: "is created with the record, with its pool, and its values are on the record",
        until: "the records area",
      },
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input and gets {}.
      {
        name: "an approved change is refused when it runs, and its dry run reports the refusal",
        until: "the platform area",
      },
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input and gets {}.
      {
        name: "the approval queue's dry run reports a refusal without claiming; the approved action may be refused",
        until: "the platform area",
      },
      // query.sql reads sqlite_master.
      {
        name: "rec_capacity and rec_capacity_claim can be queried",
        until: "the extensions area",
      },
      // records/transitions.ts: `state IS ?` (an internal error, not the refusal).
      {
        name: "an object may declare both: the state machine and the counter hold in one write",
        until: "the records area",
      },
    ],
    "test/located.test.ts": [
      // operations/approval.ts parse() JSON.parses the queued action's jsonb input and gets {}.
      {
        name: "refuses it for the assistant once approved, MCP and an import alike",
        until: "the platform area",
      },
    ],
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
