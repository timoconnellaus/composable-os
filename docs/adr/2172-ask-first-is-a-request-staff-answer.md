# ADR 2172: Ask first is a request that staff answer

Status: accepted, 2026-12-25 (stage 157). Builds on
[ADR 0503](0503-time-windows-and-staff-only-on-the-transition-engine.md) (staff only) and
[ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md) (`anyway`).

## Context

Some classes are by invitation, or need a coach's word that no level says. A class type could already be
booked by staff only, but then members did not see it and had no way to ask.

## Decision

1. **A class type has "Ask first"** (`askFirst`), beside "Staff only". Either one stops a customer's own
   booking, by the same staff-only rule in the host. A class type that is asked for first stays on the
   timetable.
2. **An ask is a record of its own** (`bookings.ask`), not a state of a booking. It holds no place, spends
   nothing and shows in no list of bookings. One person has one for each class.
3. **What refuses a booking refuses an ask**: a hold, the ages, what the class needs, booking having closed,
   and a class that is off. It doesn't wait for booking to open, because what somebody holds may open it
   sooner for them and an ask spends nothing to say so.
4. **Staff answer it on Today**, for whoever has the desk's permission. Yes calls the same `bookFor` as the
   desk, so a full class, nothing to pay with, or a rule in the way is shown to staff before anything
   happens, and the ask stays until it is settled. No is told by email, and on their phone.
5. **A yes is told by the booking confirmation**, not by a message of its own.
6. **No answer ends it** when the class starts. A person told no can't ask again for that class.

## Consequences

- `routineMail` takes up to 20 kinds for one pack, where it took 12: this one is the thirteenth of Bookings.
- Today reads the asks when it opens. It is not a live list yet.
- A class full when staff say yes offers its waitlist.
