# ADR 2142: A booking that holds no place

Status: accepted, 2026-12-25 (stage 154). Amends
[ADR 0501](0501-a-record-s-states-claim-its-place.md) (what holds a place) and
[ADR 0520](0520-a-waitlist-on-a-claimant.md) (the waitlist).

## Context

A room holds 12. When a class is "here or online", someone at home does not take a bike from someone
in the room. The host counts a place for every booking in a live state, so the thirteenth person,
who only wants the link, was refused.

## Decision

1. **`claims.unless` names a tick box that has a record hold no place.** A booking with `online`
   ticked is a booking in every other way: it spends a use, follows the booking window, and is
   cancelled with the class. It takes nothing off the count.
2. **It is allowed only where the class says so.** `allowed` names where to look: the class's own
   `online`, or else its class type's. Anywhere else the host refuses it (`claim_unless`), for staff
   too.
3. **It is settled when the booking is made.** Changing it afterwards is refused
   (`claim_unless_kept`). Someone who changes their mind cancels and books again, so a place is never
   taken by editing a tick box.
4. **It never waits.** A booking that takes no place cannot join a waitlist.
5. **An online only class has places as any other.** Everyone in it joins online, so its places are
   how many may join. The tick box is not used there: the booking tools drop it when somebody sends
   it.

## Consequences

"Places" on a class that is here or online is the room's. There is no limit on people joining such a
class online; if a gym asks for one, it is a second counter. A class with a full room still says "Join online".
