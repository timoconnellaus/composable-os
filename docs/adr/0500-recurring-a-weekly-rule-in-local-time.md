# ADR 0500: `recurring`: a weekly rule in local time, made ahead by the minute cron

Status: accepted, 2026-11-22 (stage 31, build step 1). Adds the `recurring` row of
[ADR 0404](0404-behaviours-are-the-vocabulary.md). Builds on
[ADR 0460](0460-time-zones-on-records.md).

## Context
A gym sets its timetable once (CrossFit, Tuesdays and Thursdays at 06:00) and the host must make
each week's classes from it, with their coach, room and places, so members can book them. Stage 40
(Rosters) and stage 31b (a coach's working hours) need the same thing. Three things make it hard:
clocks change twice a year, a person changes one class by hand (another coach that day) and that
must survive the timetable, and two runs of the generator must never make one class twice.

The wall-clock-to-instant conversion that survives a clock change existed only privately in
`subscriptions/offers.ts` (`paidUpMoment`), and stage 32b's allowances need it too.

## Decision
- **The wall-clock helper is shared**, `packages/core/src/time/local.ts`: `zoneOffset` and
  `realWallClock` moved from `offers.ts` unchanged (offers.ts imports them; stage 32b's session
  moved the same two functions to the same file). One implementation of each job: stage 32b's
  `wallClockToInstant`, `localParts` and `addLocalDays` (ADR 0493) are the conversions, and this
  stage adds only date-text helpers on top (`parseLocalDate`, `parseLocalTime`, `wallClockOf`,
  `isoWeekday`, `localDaysBefore`; adding days to a date string is `automations/cron.ts`'s
  `addDaysToDate`). No Temporal (workerd's is not there yet); occurrence dates are `YYYY-MM-DD`
  strings. (Merged with 32b on 2026-11-22: this stage's first `localInstant` and `localParts`
  were the same jobs and were folded into 32b's.)
- **The rule is weekly, in local wall-clock time** (spec's guess kept): weekdays (a multiSelect
  whose values are `mon`…`sun`), a local time (`HH:MM`, a text field), a length in minutes, a
  first and an optional last date, and a zone (the organisation's when empty). Not RFC 5545.
  06:00 is 06:00 on both sides of a clock change: the instant moves, the wall clock does not.
- **A time that does not exist on a change day moves forward by the gap** (02:30 when clocks go
  forward is 03:30); **one that happens twice is the first** (02:30 when clocks go back is the
  earlier 02:30). The spec said "the same rule `paidUpMoment` uses"; `paidUpMoment` only ever asks
  for midnight, so this is now stated, and tested in a whole-hour zone, a half-hour zone and one
  whose clocks move by half an hour.
- **The declaration**, on the series' object: `recurring: { generates, link, rule: { weekdays,
  time, length?, from, until?, zone? }, into: { starts, ends?, zone?, changed? }, copy?, cancel,
  ended?, closures?, horizonDays? }`. The spec's sketch had no `into`; the generated object's
  instant, zone and "changed" flag must be named somewhere, and `cancel` names the state a record
  is cancelled into. `link` and `changed` are read-only fields the host sets.
- **Generation is the minute cron's**, as the host, through `recurring.generate` (actor
  `automation`, not on MCP), one series per batch: a series is due when it is written (its create
  or update sets `core_recurrence_series.next_run_at` to now in the write's own batch) and once a
  day at 00:05 local in its zone. So "at once when a series is created or changed" is within the
  next minute, and generation has one code path. At most 60 records a run; the rest next tick.
- **Idempotent by a key in the database**: each record made writes a
  `core_recurrence_occurrence` row keyed on the series and its local date, in the batch that
  creates the record (migration 0560). A re-run reads the keys and makes nothing; two runs at once
  both try, and the second batch fails whole on the key.
- **The horizon** is the declaration's `horizonDays` (default 56). Its floor, "never less than
  the longest booking window any class type sets", is the Bookings pack's to meet when class types
  have windows (step 3); the platform does not know which field is a window.
- **Exceptions.** A write to a made record by anyone but the host that changes its times, zone,
  copied fields or state marks the occurrence edited (and sets `changed`); the series never writes
  to it again. A field the series does not set (a note) changes nothing. A cancelled or deleted
  record keeps its date's key, so it is never made again.
- **Changing a series applies at once, in the write's batch**, to its future records nobody
  edited: copied fields (places never below what is held and taken: kept at that number), new
  times, and dates no longer in the rule (moved to Trash with their key, so the date can return,
  or cancelled into `cancel` when places are claimed on them). **Ending** a series (its `ended`
  states) does that to every future record, edited or not, and nothing more is made.
- **A change that moves or cancels records with places taken is refused** by `record.update`
  (`conflict`, `rule: "recurring_confirm"`, the count and the records), and made by
  `recurring.change { object, id, values, confirm }` with that count (risk `destructive`: an AI
  asks, a person approves). A count that no longer matches is refused again. Emailing the bookers
  is the pack's (step 9).
- **Closures**: `closures: { object, from, until }` names an object of date ranges. Nothing is
  made on their dates, and a closure written cancels (a host move into `cancel`) every future
  record of the generated object it covers, one-off records included, each by its own local date
  in its own zone. Shortening or deleting a closure brings nothing back that was cancelled; dates
  never made are made by the next run.

## Consequences
- The timetable a member sees is at most a minute behind the series staff saved.
- A record's local date is its key: changing a series' zone moves its records' instants but not
  their dates.
- The concurrency between a series change and a booking made a moment before it (counted after
  the change's read) is not closed: such a booking's class is moved without the count including
  it. The booking itself is never lost.
- Trashing a series stops nothing by itself: its made records stay, and its daily run makes
  nothing while it is in Trash. Staff end a series to remove its classes.

## Amended 2026-11-22 (review, before merge)
- **Plans are guarded at commit.** A run and a change are each planned from a read and applied
  in one batch; migration 0560's `core_write_guard` makes them hold. Every write to a series and
  every run bumps `core_recurrence_series.version`; a run or a change guards on the version it
  read, so of a run and a change racing one fails (`conflict`, `recurring_stale`) and the run is
  made again on the next tick from the new series. Each record a change moves, cancels or removes
  is guarded on the places held and taken it read: a booking made in between fails the change
  rather than landing on a moved or trashed class. The consequence above about that race no
  longer holds.
- **The horizon is never less than the longest booking window**: `horizonAtLeast: { object,
  field }` names a number field (days) of another object (step 3's class type); the horizon is
  the largest live value plus one day, capped at 366, when that is more than `horizonDays`.
- **A change applies from a date**: `recurring.change { from }` (a local date); records before
  it keep the series as it was. Only occurrences from today (in the series' zone before or after
  the change, whichever is earlier) or `from` are read.
- **A series in Trash stops**: `record.delete` of a series deals with its future records as
  ending it does (removed; with places taken, refused with the count: end it with
  `recurring.change` first), and its runs make nothing. `record.restore` makes it due again.
- **A record the host cannot cancel** (no host move into `cancel` from its state) with places
  taken refuses the change up front (`recurring_cannot_cancel`, naming the records).
- **Closures are confirmed like a change**: creating a closure, or moving its dates, that
  cancels records with places taken is refused with the count; `recurring.close { confirm }`
  (risk `destructive`: an AI asks, a person approves) makes it. An edit that leaves the dates as
  they were cancels nothing, and a changed range cancels only the dates it did not cover before,
  so a class staff reopened stays open.
- **Cost.** Cloudflare's limits (developers.cloudflare.com/d1/platform/limits/ and
  /workers/platform/limits/, read 2026-11-22): 1000 D1 queries per Worker invocation on Workers
  Paid (50 on Free), and a `db.batch()` counts as one; 10,000 subrequests per invocation on Paid
  (D1 queries count); 100 bound parameters and 100 KB per statement. A run's writes are one batch;
  each record made costs about five individual reads. So a run makes at most 25 records
  (`RECURRING_MAX_PER_RUN`) and a minute tick at most 100 across every series
  (`RECURRING_MAX_PER_TICK`), about 500 queries, half the Paid limit, leaving room for the rest of
  the minute cron. A Free-plan deployment would need smaller numbers. Fairness: due series run
  oldest due first, and one with more to make is due again "now", behind every series due before
  it, so a large timetable cannot starve the rest. A run that fails on a conflict is tried on the
  next tick; any other failure in an hour.

## Amended 2026-11-22 (stage 31a step 3)
- `horizonAtLeast` may name another extension's object with a number field this extension adds
  to it (the Bookings pack's `opensDays` on Programs' class type, ADR 0505).

## Note (2026-11-22, stage 32b build step 6): the other "recurring"
`sellable.recurring` (a plan paid every period, ADR 0485) and its `grants` (what a subscription
gives, [ADR 0510](0510-what-a-subscription-grants.md)) share this behaviour's word and nothing
else. The documents call that one `sellable.recurring.grants`, never "the recurring behaviour".

## Amended 2026-11-23 (stage 45 step 1): field-level exceptions
"Exceptions" above no longer holds for copied fields. A copied field changed by anyone but the
host (a coach swapped on one class) is that record's own field exception, and the series still
writes the record's other fields; a change of its times, zone or state still detaches it whole.
Records detached under the rule above stay detached whole; `recurring.follow` makes one follow
again. An edit to one of a series' records and a change of the series guard each other per
occurrence (`core_recurrence_guard`), so they cannot overwrite each other; edits of different
records do not contend. See [ADR 0620](0620-field-level-exceptions-in-recurring.md).

## Amended 2026-11-24 (stage 59 step 1): the interval rule
"The rule is weekly" above still holds for a rule without `unit`. A rule may now say every N
weeks on given weekdays, every N months on a day (the last day when the month is shorter) or every
N years on a date, fixed on the calendar from `from`, and a length in days (`lengthDays`). See
[ADR 0860](0860-the-interval-rule-in-recurring.md).

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Where this ADR says D1, read the client's Postgres schema, which the host reaches through
Hyperdrive; the decision stands. D1's own limits no longer bind; the bounds set from them stay in
the code as they are.

## Amended 2026-12-22 (stage 102): a preview, no confirm when nothing booked moves, and a swapped weekday

Three changes to how a series is changed.

- **A weekday swapped for another moves the record.** When a change takes as many weekdays out of
  a week as it puts in (Tuesday for Thursday), each week's record moves to the new day, in order,
  with everything that follows it (a class's bookings), and its date's key moves with it. Before,
  the old day's record was cancelled or removed and the new day's made, so a booked class lost
  its bookings. A record does not move when the new day is before the date the change applies
  from, already has a record, is closed or has passed: then the old rule holds (cancelled or
  removed, and the new day made). A weekday dropped with none joining still cancels.
- **`recurring.change { preview }`** writes nothing: it is refused with rule `recurring_preview`,
  the count, the followers and the records with places taken that would move or be cancelled (each
  moved one with the date it goes `to`), an empty list when there are none. A screen shows it
  before the person confirms.
- **`confirm` is optional on `recurring.change`.** A change from a date that moves or cancels
  nothing with places taken is made without it; any other is refused with the count, as
  `record.update` refuses it.

A pack calls `recurring.*` on its own objects without listing it: the operation is granted by the
object it names, as `record.*` is.

## Amended 2026-12-22 (stage 102): `recurring.split`, weekdays given a series of their own

Changing the time of one weekday of a series that is on several (Monday's class to 7:00, the
others staying at 6:00) needs a second series. Dropping the weekday and making a series for it
cancelled that weekday's booked records. `recurring.split { object, id, weekdays, values, from,
preview, confirm }` does both in one batch: the series loses the weekdays named, a new series is
made from `values` (as many weekdays as leave), and each week's record on a leaving day becomes
the new series' record of that week: its link, its date's key, its times and copied fields are
the new series', and everything that follows it stays. A record changed by hand keeps its own
times and goes too. A record whose new day is closed, has passed or is before `from` is cancelled
or removed as a dropped day's is. It previews, counts and is confirmed as `recurring.change` is,
and is granted and approved as it is (a human-only field among `values` waits for a person).
The new series' first date must be on or after `from` (refused otherwise, reason `first_date`):
one that started earlier would make the leaving days a second time beside the records that stay
with the first series before `from` (the review, 2026-12-22). The operation does not check that
the new series keeps the old one's other fields; whoever may write the series could change them
with `record.update` too.

## Amendment, 2026-12-25 (stage 154, ADR 2143)
`closures.copy` names fields of the records a closure cancels and the closure's own field each is
filled from, written in the same update as the cancel: a closed day's words reach every class it
cancels. See [ADR 2143](2143-a-cancelled-class-stays-on-the-timetable.md).

## Amended 2026-12-25 (stage 145, ADR 2053): a closure is also a special day

A closure is listed in Settings → Opening hours as a day the business is closed, and a special day
there that stops classes makes a closure through this behaviour. `closurePreview` counts what a
closure would stop on one date, the occurrences not made yet included.

## Amended 2026-12-27: what goes with each one made (stage 173, [ADR 2335](2335-what-goes-with-each-weeks-class.md))

`also` names an object whose records go with each record the host makes: a second coach every week.
`recurring.join` puts one on those already made.
