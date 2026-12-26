# ADR 2061: A hold cancels only the bookings it showed

Status: accepted, 2026-12-25 (stage 146). Amends
[ADR 0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md): the business may cancel
one person's bookings without cancelling the class.

## Context

Someone put on hold usually has classes booked. Staff may want them kept or cancelled, and must see
which before they choose.

## Decision

1. `person.hold.preview` lists what the person has booked, or waits for, that starts inside the hold,
   across every object with `personRules`. What starts after the hold ends stays theirs.
2. `person.hold.start` cancels only when it is given the ids that were shown
   (`cancelBookings`). When what they have booked is no longer that list, nothing happens and staff
   are asked to look again (`bookings_changed`).
3. The bookings move to the state the object names (`personRules.cancel`, Bookings'
   `cancelled_by_us`), as the host, in the hold's own batch: what they used is given back and nothing
   counts as a late cancel.
4. Ending a hold early brings no booking back. The place may be someone else's by then.
5. What they pay is not touched by a hold. The screen offers to pause it, which is
   `subscription.pause` with its own rules: a pause the plan or the provider refuses is said, and the
   hold stands.

## Amended 2026-12-26 (stage 180, ADR 2401)

A suspension may also take bookings away without giving back what they used, and taking a suspension
back makes those that still have a place again. A hold staff set by hand works as above.
