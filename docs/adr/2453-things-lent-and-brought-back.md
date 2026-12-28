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
6. **Given back is one press**, with Undo. It is free again at once.
7. **Somebody gives up what they keep in the app, and what that means depends on the thing.** A locker is
   emptied where it stands, so it is free at once, and the staff who hold the pack's lending permission
   are told to clear it. Anything else is still in their bag: it is charged no more from that moment, is
   due back when what they paid for ends, and stays on "What's out" until the desk has it. The pack says
   which things are free at once (`lends.giveUp`).
8. **It is lent where it is.** The app says which location each one is at, the person's own first, and
   leaves out a location the public isn't told of. When nobody names one, the host picks at their own
   location and never at another. The desk is given only what is at the location it chose.
9. **Somebody taking one themselves is asked what a booking asks**, in its order: a hold of any kind, a
   suspension and a health answer among them (ADR [2060](2060-one-place-that-says-whether-a-person-may-book.md)),
   a parent's signature, and who to call in an emergency. They read the same words as when they try to
   book. The desk still can: staff see the person and decide.
10. **An AI that lends waits for a person.** Lending puts a price on somebody's next payment, as adding a
   charge does, so a person says yes first.
11. **One late is taken as not coming back** for anything that starts within the day, so the same belt is
   not promised to the next class.
12. **A paused plan keeps its locker.** Their things are in it, and they are coming back. Each week or
   month is still charged as it starts, waits while the plan is paused, and is paid with a payment after
   it starts again. A locker that came free with the plan stays free. Taking it back for a pause would
   empty it for somebody away two weeks; an order to pay each month would ask for money from somebody who
   was told nothing is taken while they are away. They can give it up at any time. If the plan ends
   instead, what waited becomes an order to pay, and the locker is due back (4).

## Consequences

- No new table: a loan is the pack's own record, in Trash, search and the timeline like any other.
- A week or a month is counted from the day it was taken. Nothing is given back for the days left of one.
- `lend.options` tells a screen what is free, how it can be had and what it costs this person. It counts
  among records a customer can't read one by one, and names none of them.

## Proof

`packages/core/test/lends.test.ts` and `apps/runner/test/shop-hire.test.ts`: the last one goes to one of
several who ask at once; a locker is charged each month until the day it is given up; one charge for one
not brought back, however often it is pressed.
