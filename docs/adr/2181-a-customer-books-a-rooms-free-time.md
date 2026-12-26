# ADR 2181: A customer books a room's free time, inside the room's own limits

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 158 step 1). Builds on ADRs
[0763](0763-the-customers-check-on-a-free-time.md),
[2051](2051-a-thing-that-keeps-hours.md) and [2131](2131-limits-on-how-much-one-person-books.md).

## Context

The host works out a coach's free times and holds a customer to them (ADR 0763). A room has no coach
and no shifts. It has hours (ADR 2051), and limits of its own: how far ahead, how often one person may
have it.

## Decision

1. **A thing customers book by time says how** (`occupies.open`): the box that opens it, its lengths, how
   many minutes between starts, how many days ahead, the most one person has in a day and in a week, and
   whether they may book two in a row.
2. **The free times are worked out when asked for** (`rooms.free`, a pack's tool only). A start is free
   when the room's hours cover the whole of it, special days and closed days counted, nothing takes the
   room, and the people coming fit at every moment. One past a limit of that person's is given with
   which limit, so a screen can say "You've booked the sauna today" and not show an empty day.
3. **A customer's booking is held to the same**, as it is written: open to them, one of the room's
   lengths, a free start, inside the days ahead, within every limit. The limits are counted again in the
   batch (ADR 2131), so two taps are not two bookings.
4. **Staff are told and not bound** (`rooms.passes`). A room booked for someone at the desk may be outside its
   hours, sooner than its next start or a third time that day, once they say so. The clash, the number of
   people and the ages bind them too.
5. **A caller outside learns only that a time is not free** (`not_free_time`), never whether a class or
   another person has it.
6. **A move is the same booking at another time.** It stays as long, for as many, and neither its old time
   nor its own count is in its way.

## Considered

- **A room as a kind of staff member**, with shifts for hours. Rejected: it would be rostered, paid and
  offered to give one to ones.
- **Hiding times past a limit.** Rejected: a member would read a free sauna as full.

## Consequences

- One question covers at most 31 days. Nothing is stored: each read works the times out again.

## Amended 2026-12-26 (stage 167, [ADR 2270](2270-an-adult-with-a-child.md))

A room may want an adult with a child, and words ticked, as a class type does. The people coming are
counted already, so the adult takes no place of their own.
