# ADR 2413: A guest's place goes with the member's

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 181). Builds on ADR
[2271](2271-the-adults-place-is-made-with-the-childs.md).

## Context

When the member can't come, their friend has nobody to come with. Both need to be told, and what the visit took
has to go back once.

## Decision

1. **A member's booking that is given up takes their guests' with it**, in the same write. The member reads
   "Tom's place goes too" before they confirm: when they cancel a class or a room, change to another class, or
   move a room to another time. The friend is told by email.
2. **The other way it does not.** A guest taken back leaves the member's own place alone.
3. **What the host takes away is followed by the minute step** (`runGuestsDue`): a class called off, a hold, a
   record in the Trash.
4. **A visit is settled two hours after it ends**, once. It came unless somebody marked it missed, or nothing
   was booked and they never checked in. One that was missed gives back the free one or the pass's visit.
5. **A price is asked for then**, on the member's next payment, or on an order of its own when they have none
   coming. Never at the booking, and never for a friend who didn't come. The visit's id keeps it to once.
6. **A guest's place is spent by nobody's plan.** It is marked as paid for another way, so the member's own
   classes left are as they were.

7. **A visit follows what it is for.** When the class or the room booking has a new time, day or location, the
   door, the link and the charge go by the new one at once (`guests/moved.ts`), and the minute step writes it to
   the visit. The guest keeps their place.
8. **Staff can't move a guest's booking to another class.** They would have no member there. It is cancelled
   instead.

## Consequences

- A member can bring a friend with no card on file. What they owe is then on their account, as a set fee is.
- A visit cancelled a minute before costs nothing. A gym that wants a late fee for a guest can't have one yet.
