# ADR 2272: The business's own words to tick, and people who only watch

Status: accepted (owner, 2026-12-25, with the gym app plan;
[stage 167](../stages/167-an-adult-with-a-child.md)). Builds on ADR
[2041](2041-ages-checked-wherever-someone-books-or-buys.md).

## Context

Classes for little ones come with conditions no field can hold: toilet trained, can swim 50 metres. And
parents ask if they may sit and watch.

## Decision

1. **One line of the business's own words is ticked before anyone books** (`ages.tick`): a class type's
   or a room's. The host refuses with `tick_needed` and the words, and takes the booking when the same
   words come back. The booking keeps them as they were (`agesOf.tick`).
2. **Everybody who books ticks it**, adult or child. Staff who book for somebody tick it for them, or book
   anyway.
3. **It is a tick, not an agreement.** Nobody signs, nothing is versioned, and it says nothing in law. A
   waiver or a health form is an agreement (ADR 0640).
4. **"People can come to watch" is said on the class and never booked**: a yes or no and a line of
   words. Somebody watching takes no place, so nobody counts them.

## Consequences

- Changed words are asked for again on the next booking, and not on those made.
- A weekly booking is ticked once, when it is set. If the words change later, the next week is not
  booked and the person is told.

## Proof

`apps/runner/test/bookings-adults.test.ts` ("what is ticked before booking").
