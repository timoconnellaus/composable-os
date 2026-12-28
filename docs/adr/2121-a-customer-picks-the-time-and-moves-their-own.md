# ADR 2121: A customer picks a free time, and moves their own booking until it would be late

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 152 steps 1 and 2). Amends ADRs
[0503](0503-time-windows-and-staff-only-on-the-transition-engine.md),
[0551](0551-staff-bound-windows-and-a-move-only-by-its-new-record.md) and
[0762](0762-open-hours-and-free-times.md).

## Context

Free times and the check on a customer's time were built by stage 49 (ADRs 0762, 0763) and nothing
used them. Moving a booking was staff's alone. The drawing lets a member move their own for free until
the same moment they could cancel for free.

## Decision

1. **A move may have a window of its own for customers** (`states.moves.customerWindow`). Staff keep
   theirs: a booking may be moved by staff until it starts and by its client until a late cancel would
   begin.
2. **A move is still a new record** that names the old one (ADR 0551). A customer may make it only for
   a record of their own, and only where the object declares that move by `customer`. The old one is
   closed, what it spent comes back and the new one spends, in one batch. Somebody else's booking is
   answered as one that does not exist.
3. **The free times answer until when each could still be cancelled for free.** The host works it
   out as it will judge the cancel, so no screen adds up hours.
4. **"Anyone free" picks the first coach free at that time when the member checks it.** The booking is
   then made with the coach they were told, or refused.
5. **A time that has gone is one answer, whatever took it.** The database refuses the second of two
   bookings of one time. The member is told someone just took it, with the day's times that are left,
   and never whether it was the coach or the room.
6. **A coach whose every time is taken is not listed.** Listing them would lead to an empty page.

## Consequences

- After the late point a member cannot move, and cancelling uses the session. The app says so before
  they confirm. Staff can still give it back.
- A gym that wants no moves by members has no switch for that yet. It can bring the late point
  forward.

## Amended 2026-12-25 (stage 166, [ADR 2262](2262-a-customer-changes-a-booking-to-another-time.md))

There is a switch now: a move may name a boolean setting (`customerIf`), and class bookings do. One
to ones still have none.

## Amended 2026-12-27: moving has its own limit (stage 174, [ADR 2340](2340-what-cancelling-a-one-to-one-costs.md))

A one to one may say until when it can be moved, apart from until when a cancel is free. Left empty, both end
at the same moment, as here. A client whose coach has a stand-in may cancel for free at any time (ADR 2346).
