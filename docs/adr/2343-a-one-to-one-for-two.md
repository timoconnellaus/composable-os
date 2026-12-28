# ADR 2343: A one to one for two people

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADRs [2120](2120-lengths-uses-and-paying-at-the-business.md) and
[2122](2122-what-pays-is-told-before-booking.md).

## Context

Two friends share a session, each at a lower price. Some sessions are only for two. The person booking
may bring someone the business has never met.

## Decision

1. **A one to one is for one, may be for two, or is only for two.** It starts at one.
2. **The second person is a name, or somebody from the family of the one who books.** A name makes no
   record. A member can't look other members up.
3. **Only for two is the host's rule** (`states.create.requiresOne`): the booking is refused for everyone,
   staff and an assistant included, unless it names who comes. A pack's screen can't forget it.
4. **The price for two is per person.** Left empty, it is the price for one. It is a price like any other,
   so it can differ by location. The price for people on a plan (ADR 2430) is for one person on their own:
   for two, everybody pays the price for two.
5. **Each can pay half, if the business allows it.** The one who books pays their own part and what the
   coach costs on top. The second person's part is written on the booking and paid at the business.
6. **A pass pays for two only where the session is only for two.** Otherwise a pass bought for one person
   would be a session for two.

## Consequences

- **Ages, holds and needs are asked of the one it is booked for, not of the second person**, family or not.
  The second is often only a typed name, which nothing can be asked of. A rule for family alone would be
  passed by typing the name instead. Staff see who else is coming, and who to ask.
- The second person gets no emails and has no booking of their own. The booking is the first person's to
  move or cancel.
- No migration.
