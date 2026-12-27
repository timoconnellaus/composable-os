# ADR 2252: Who is next, and how many may wait

Status: accepted, 2026-12-26 (the owner, for all pieces of the gym app plan; stage 165). Amends
[ADR 0520](0520-a-waitlist-on-a-claimant.md), where a waiter's order was when they joined.

## Context

Staff could not put anyone first, and a waitlist could grow to forty people who would never get in.

## Decision

1. **`claims.waitlist.order` names a moment that says who is next**, where it is set; otherwise it is
   when the record was made. Everyone waiting now keeps their order, with nothing to fill in.
2. **`waitlist.moveUp` puts one person first** by writing a moment just before the first one's. The
   others keep their order behind them.
3. **`claims.waitlist.most` is the most who may wait**, a class type's number over the
   organisation's. A customer's join past it is refused as `list_full`. The count is made again as
   the batch commits, so two people joining at once never pass it.
4. **Staff are not bound by it**, as with the other limits
   ([ADR 2131](2131-limits-on-how-much-one-person-books.md)).
5. **Who changes the number later keeps everybody already waiting.** Nobody is taken off.

## Consequences

A business already running has no limit until it sets one. The gym's setup starts a new gym at 10.
