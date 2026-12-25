# ADR 2051: A thing that keeps hours of its own

Status: accepted, 2026-12-25 (stage 145). Builds on ADR
[2050](2050-opening-hours-and-special-days.md).

## Context

A boxing area opens only while a coach is there. A creche has hours of its own. The rest of the
building follows the gym. Doors, saunas and offices will each say the same, and a pack that worked
it out itself would get the clocks and the holidays wrong in its own way.

## Decision

**An object declares `keepsHours: { field }`.** The field is a `select` with exactly three answers:
`business` (the same as the location), `staffed` (only while someone is on) and `own`. The host
reads the field and answers for each record in `openingHours.now`, beside the location's answer.

- The words on the three answers are the pack's. The answers themselves are fixed, so the manifest
  check refuses a fourth, a missing one, or a field whose options a business can edit.
- **A record's own times are the host's** (`core_own_hours`), set with `openingHours.set`. They
  need the overlap check and the clock arithmetic, which a pack's field has no way to do.
- A record that names no answer follows the location.
- Its own hours never reach past the location's: when the gym is shut, so is the creche.
- A special day may shut a record that keeps its own hours. A record on `staffed` follows that
  day's staffed hours with nothing said about it.
- **Who may read a record's hours is who may read the record.** The records come through the
  visibility seam as the caller, so an object that is not public is left out of a visitor's answer.

Bookings' `room` is the first: Settings → Opening hours lists every room.

## Consequences

- The host says a room is shut and why (`staffed` or `closed`). It refuses nothing yet, because
  nobody books a room themselves until piece 18, and a class in a room is the timetable's.
- An object that belongs to a location is listed with that location. One that names none is listed
  with the main location.

## Amended 2026-12-25: free times read a room's hours (stage 158, [ADR 2181](2181-a-customer-books-a-rooms-free-time.md))

What keeps hours may be booked inside them: the host reads a room's open stretches over several days, special
days and closed days included. With no hours said, every hour is offered but for closed days.
