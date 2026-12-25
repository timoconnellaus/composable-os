# ADR 2180: A room may be shared by the place, counted at every moment

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 158 step 1). Amends ADRs
[0765](0765-occupies-the-claim-on-a-thing.md) and
[0844](0844-the-room-calendar-and-provisional-and-title-on-occupies.md).

## Context

A claim on a room took all of it (ADR 0765). A recovery room fits four, and people who booked
separately share it: one has it from 5:00 to 6:00, another from 5:30 to 6:30. A class counts its
places because everyone comes at the same time. Here every booking has its own times, so a count kept
on the room would be wrong for part of the hour.

## Decision

1. **A record says how many people it brings** (`occupies.people.field`), and the room says the most it
   fits and whether it is shared (`most`, `shared`). More than it fits are refused for everyone, staff
   included, whether the room is shared or not.
2. **While a room is shared, a record takes a share of it** (`core_thing_share`, migration 2380): so many
   people, from when to when, the minutes kept free after it included. The most in the room at once is
   reached as the new booking starts or as another starts during it, so the count is taken at those
   moments. A 60-minute booking at 5:30 sees what began at 5:00.
3. **The database refuses what does not fit**, in a trigger, as it refuses two whole claims. Writes in a
   client's schema run one batch at a time, so of two phones taking the last place one gets it.
4. **A share and a whole claim never meet**, whichever was made first. A class, a one to one and a
   time staff keep take the whole room.
5. **Changing the room moves its claims.** Turning sharing on or off, or fitting fewer, is refused while
   what is booked does not fit the new way.
6. **A claim is made while one of several boxes is on** (`occupies.only` takes a list): a room marked
   "one booking at a time", as before, or one customers book.

## Considered

- **A count for each quarter hour.** Rejected: a booking could then only start on the quarter, and one
  long booking would write dozens of rows.
- **A whole claim on one numbered spot.** Four spots, each booked whole. Rejected: two hours free on two
  different spots would read as full, and a couple would need two bookings.

## Consequences

- Migration 2380 adds a table, two functions and two triggers, and changes no row. A release before it
  runs on this schema and writes no share, so it could book a class over a shared booking until it is
  replaced.
- The room calendar (ADR 0844) shows shares beside whole claims.
