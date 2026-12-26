# ADR 2021: A client reads their own appointments

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 142). Amends ADR
[0764](0764-appointments-in-the-bookings-pack.md) (an appointment had no customer). Builds on
[0402](0402-staff-and-customers.md), [0439](0439-what-a-customer-reads-through-their-own-records.md),
[0447](0447-the-signed-in-scope.md) and [0540](0540-the-family-link.md).

## Context

A one to one is booked by staff for a client. Until now the client could read none of it, so it could
not be in their calendar.

## Decision

1. **`bookings.appointment` has a `customer`,** its `person`, and opens to guardians. They read what,
   when, where, with whom and how it stands: `person`, `service`, `staffMember`, `room`, `startsAt`,
   `endsAt`, `timezone`, `state`.
2. **They never read** the staff's note, what paid for it, who booked it, or why it was cancelled.
3. **They change nothing.** `write` is empty. Booking and cancelling by a client come with the stage
   that builds them, through the pack's own tools.
4. **A service's title** is read by every signed-in customer when they may book it, and, when only
   staff book it, by a client of one through their own appointment (`customerVia`). Its price, notes
   and rules stay the business's.
5. **It declares `calendarEntry`,** so it is in the client's calendar and in their private link. A
   service only staff book shows its title there too, as a class only staff book does; a business
   that wants no titles in the link turns names off (`calendarNames`).

## Consequences

- A title a business would not want its client to see (a note to staff in a service's name) is now
  seen by that client. The overview of Bookings says so.

## Amended 2026-12-25 (stage 152, ADRs [2121](2121-a-customer-picks-the-time-and-moves-their-own.md) and [2123](2123-one-to-ones-in-bookings.md))

- Points 1 to 3: the client now books, moves and cancels their own, so they also read what they chose and
  what paid for it (`lengthOption`, `holder`, `uses`, `paidOtherwise`, `owes`, `amount`, `paidAt`). They
  still never read the staff's note, who booked it or why it was cancelled.
- Point 4: a service is `public` once a person opens it to members, with its title among what is read,
  in place of the title every signed-in customer read. One the desk keeps is read by the client booked
  for it alone (`customerVia`), so its title no longer reaches other customers.
