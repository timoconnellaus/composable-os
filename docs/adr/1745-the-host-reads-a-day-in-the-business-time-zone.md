# ADR 1745: The host reads a day in the business's time zone

Status: proposed, 2026-12-22 (branch `cloud/host-business-day`). Decision 1 is built for
discounts on the branch; decisions 2 and 3 are designed and not built. Waits for the owner's yes.
If agreed, it amends [ADR 0693](0693-the-discount-behaviour-codes-automatic-prices-one-deal-limits-held-by-the-database.md)
(a discount's dates) and [ADR 0460](0460-time-zones-on-records.md) (date triggers) by dated notes.

## Context

A date with no time (`2027-01-31`) means a day where the business is. The host's clock is UTC,
and in several places it read such a date as a UTC day:

- a discount "until 31 January" ran to the end of 31 January in UTC, which in Sydney is 11 am
  on 1 February, and one "from 1 January" began at 11 am (found by the offers review, PR 984);
- a part-paid ticket order's balance reminders count "due in a week or tomorrow" in UTC days
  (the ticketing review, PR 1001);
- a date trigger such as the knowledge review reminder fires on the UTC day (the knowledge
  review, PR 988).

Packs had the same habit in their own code and now read the business's day through the SDK
(`businessDay`, PR 998). The host already knows the zone: the organisation's time zone in general
settings (`loadGeneralSettings`), with the helpers in `packages/core/src/time/local.ts`
(`localDay`, `localDateStart`) that invoices (`businessDays`), Today and dashboards use.

## Decision

1. **A date the host weighs against now is a day in the organisation's time zone.** It runs
   from that day's first instant there through its last (`localDateStart` of the day, and of
   the next day less one millisecond), so a day across a change of clocks is 23 or 25 hours.
   "Today" beside it is `localDay(now, zone).date`. With no zone set, UTC, as now.
2. **A datetime stays a moment.** Nothing here changes a field that holds an instant, or one
   with its own zone field (ADR 0460): a record that names its zone keeps it.
3. **The host never cuts a date off an instant** (`now.slice(0, 10)`) to mean today. New host
   code takes the day from `time/local.ts`.

Built here: a discount's `from` and `until` (`packages/core/src/discounts/deal.ts`), for a code
and for an automatic discount, including the query that picks the automatic candidates.

Added 2026-12-26: a stage's closed date when it is a plain date (`records/stages.ts`), and the
last day of access from a source whose `until` is one (`visibility/access.ts`). No pack in this
repo declares either as a date, so no stored value of theirs changes.

## Not built, and why

- **Balance reminders.** The pack's windows and the instant the host stores as a balance's due
  time have to move together, or reminders go out a day early or late. Next step: store "due on
  a date" as the end of the business's day, then build the pack's windows from the business's
  midnight (`businessZone` in the SDK).
- **Date triggers.** ADR 0460 gives a trigger the deployment's automation time zone, or the
  record's own. Whether "the business's day" is the automation zone or the organisation's zone
  when the two differ is the owner's to say. One zone would be simpler.
- Stored values are not rewritten. A discount already live keeps its dates; only the instants
  they stand for move, by the zone's offset.

## For the owner

1. Is the organisation's time zone the one zone for "the business's day", also where an
   automation time zone is set? Working default: yes.
2. A discount that is live today starts and ends up to a day differently once this merges
   (in Sydney, 11 hours earlier at both ends). Working default: accept it, since nothing is live.

## Consequences

- An owner's "until 31 January" ends at midnight where the business is.
- A business with no time zone set behaves as before.
- One more read of general settings each time a deal is worked out.
