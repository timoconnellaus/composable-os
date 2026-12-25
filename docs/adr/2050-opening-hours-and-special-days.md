# ADR 2050: Opening hours, staffed hours and special days

Status: accepted, 2026-12-25 (stage 145). Builds on ADR
[0910](0910-locations-a-base-record-inside-the-one-organisation.md) (locations). Beside, and not
part of, ADR [0762](0762-open-hours-and-free-times.md) (when one member of staff takes
appointments). Spec: [stage 145](../stages/145-opening-hours.md).

## Context

A gym that is open 24 hours has someone at the desk for six of them. Its members ask two different
things: can I come in, and is someone there. Its website, its app, its rooms and later its doors
each need the answer, and it changes on a public holiday and on the night the clocks change.

## Decision

**Two weekly shapes for each location, Open and Staffed** (`core_location_hours`, migration 2250).
Each is a list of `{ days, from, to }` on the location's own clock. A day may have several.

- A stretch that ends at or before it starts runs past midnight. One that ends when it starts is
  24 hours. "24 hours, every day" is one stretch over seven days.
- **Not set is null; nobody on is an empty list.** Null says nothing, and nothing is refused
  because of it, so a business that never opens the page works as before.
- Two stretches that overlap are refused (`hours_overlap`).
- Staffed time counts only while the location is open, on every day. Where Open is not set, it is
  taken as it stands.

**A special day is one row for a location and a date** (`core_special_day`): a name, and for Open
and Staffed apart one of `usual`, `hours` (with that day's times) or `closed`. It replaces what
starts on that date. A stretch that began the evening before still runs to its end.

**The host answers one question, `openingHours.now`**: whether the location is open, whether it is
staffed, whether each room is open, and when each next changes. It is open to staff, customers and
the public. It answers with hours, room names and the names of special days, and nothing typed by
staff for staff. Every screen reads it, and none works it out again.

**Clocks.** A stretch is turned into two instants through the location's zone, then compared with
the moment asked about. On the night the clocks go back a stretch from 10:00 pm to 6:00 am is nine
hours long, and on the night they go forward it is seven.

**Setting them is `settings:manage`.** Reading what Settings shows is any staff member's.

## What was not chosen

- **Reusing `core_staff_hours`.** Those hours say when one person takes appointments, and count as
  free time to book. A person off sick would close the gym.
- **Hours as fields on the location record.** Special days and rooms need rows of their own, and
  `location.update` would then have to carry the closing of a day's classes.

## Consequences

- The inbox's reply targets (stage 36 step 5) count in these hours. That step does not build its
  own.
- The page in Settings sets the main location's hours. The operations take any location; piece 28
  of the gym app adds the switcher.
- Migration 2250 only adds tables, so the release before it runs against the new database.
