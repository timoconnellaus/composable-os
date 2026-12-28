# ADR 2504: What a door says happened

Status: accepted, 2026-12-26 (stage 190). Builds on [ADR 2290](2290-a-visit-is-one-record.md).

## Decision

1. **Each event is taken once,** by the lock company's id for it, in the order it happened, with the time it
   happened, however late it arrives (`core_linked_door_event`). Kept 90 days, as the door log is.
2. **An opening is a visit** at the door's location, with the booking there was then. The door of a room is
   for that booking.
3. **A refused try keeps the reason** as "may they come in" gives it for that moment, and is in the same
   list as a try on a phone or the tablet. The door shows a red light and nothing else; the person reads
   why on their own phone.
4. **A card nobody has** is kept with no person and no number.
5. **More than one person for one entry** is on Today until someone has looked at it. It names the door, the
   time and whose entry it was, and says that they may not know the others came in. Nothing is sent to the
   person, and it counts as no warning.
