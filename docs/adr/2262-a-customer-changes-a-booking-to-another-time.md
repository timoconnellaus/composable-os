# ADR 2262: A customer changes a booking to another time, for what they paid

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 166). Amends ADRs
[0551](0551-staff-bound-windows-and-a-move-only-by-its-new-record.md),
[0560](0560-a-paid-line-moves-a-record-that-exists.md) and
[2131](2131-limits-on-how-much-one-person-books.md); follows
[2121](2121-a-customer-picks-the-time-and-moves-their-own.md), which did this for one to ones.

## Context

A member who could not come cancelled, then booked another class and hoped a place was left. Only
staff could move a class booking. ADR 2121 left out a switch for a business that wants none of it.

## Decision

1. **A customer may move their own class booking** by making the new one with `movedFrom`, until a
   cancel would be late (`customerWindow`). The old place is given up in the batch that takes the
   new one, so a full class changes nothing.
2. **`states.moves.customerIf` names a boolean setting.** Off, a customer may not make the move.
   Staff may.
3. **What was paid moves with it.** A booking paid by card keeps its order and its price. One that
   costs more now is refused with both prices (`rule: "dearer"`): they cancel, in time for a refund,
   and buy the other. One that costs less gives nothing back; the member is moving, not buying again.
4. **The booking being left does not count against a limit** (at once, in a day, at the same time, in
   a row) on the way to the new one.
5. **Bookings offers the same class type only.** The host's rules allow any class; the pack's tool
   keeps to what the member chose.

## Consequences

- A week changed on a class booked every week is that week only: the host does not book it again, and
  the weekly booking goes on.
- Taking a difference in price at the change is left for the piece that takes payments in the app.

## Proof

`packages/core/test/booking-rules.test.ts` ("a member changing to another time"),
`apps/runner/test/bookings-repeats.test.ts` ("changing to another time") and
`apps/runner/test/bookings-drop-in.test.ts` (a paid one, dearer and cheaper).

## Amended 2026-12-26 (stage 167, [ADR 2271](2271-the-adults-place-is-made-with-the-childs.md))

A change of a child's booking brings the place its adult has for them. An adult whose child depends on
their place is asked about both first.
