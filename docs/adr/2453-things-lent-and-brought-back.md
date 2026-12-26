# ADR 2453: Things lent and brought back

Status: accepted, 2026-12-26 (stage 185). Builds on ADRs [0550](0550-timed-moves-and-a-cancel-that-races-a-booking.md)
(timed moves), [2430](2430-what-members-pay-is-a-price-on-the-thing.md) (what members pay) and
[2452](2452-each-location-has-its-own-stock.md) (locations), and on the claims `occupies` keeps.

## Context

A gym lends a belt for a class, a harness for a week and a locker by the month. Each is one thing with
a number, or a pile of several alike. Something lent is not sold: it comes back, and the next person has
it. Money for it should go where the rest of what somebody pays goes, never through a second way to pay.

## Decision

1. **`lends`, a behaviour on the record of a loan.** The object also declares `occupies`, so the
   database never lets one thing be out to two people at once, and `states`.
2. **The host writes the loan.** It picks a free one, or takes the one named if that is free; says when
   it is due back; and works out the price for this person. No caller can name a price or a date.
3. **What it costs goes on the person's next payment** (`owing`), or on an order to pay when staff lend
   it and no payment is coming. Somebody who takes one in the app for a week or a month needs a payment
   coming.
4. **A locker is kept until it is given up.** Each week or month is charged when it starts, once however
   often the minute step asks. The one that has started stays paid for. When there is no payment to put
   the next one on, it is due back instead, and staff are told.
5. **Late is told, never charged.** An hour after it was due the state moves to late, and the person is
   told once. Charging for one that isn't coming back is `lend.charge`: a person's press, the amount set
   on the hire, once, and only while it is out. It needs the permission to change what people pay.
6. **Given back is one press**, with Undo. It is free again at once. When somebody gives up a locker in
   the app, the staff who hold the pack's lending permission are told to clear it.
7. **One late is taken as not coming back** for anything that starts within the day, so the same belt is
   not promised to the next class.

## Consequences

- No new table: a loan is the pack's own record, in Trash, search and the timeline like any other.
- A week or a month is counted from the day it was taken. Nothing is given back for the days left of one.
- `lend.options` tells a screen what is free, how it can be had and what it costs this person. It counts
  among records a customer can't read one by one, and names none of them.

## Proof

`packages/core/test/lends.test.ts` and `apps/runner/test/shop-hire.test.ts`: the last one goes to one of
several who ask at once; a locker is charged each month until the day it is given up; one charge for one
not brought back, however often it is pressed.
