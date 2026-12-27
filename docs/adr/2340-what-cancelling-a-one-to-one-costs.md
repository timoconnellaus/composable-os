# ADR 2340: What cancelling a one to one costs, in steps

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADRs [2240](2240-what-a-late-cancel-or-a-no-show-costs.md) and
[2121](2121-a-customer-picks-the-time-and-moves-their-own.md).

## Context

ADR 2240 gave classes one cancel rule: the visit is used, with a fee or some credit beside it. Businesses
that sell one to ones use more: half the price inside a day, a set amount, all of it on the morning, or
"you can move it but not cancel it". Two or three of these follow each other for one booking.

## Decision

1. **A step may cost a `share` of the price or a set `amount`**, beside `uses` and `no`. The visit
   comes back and that money is owed in its place. A set amount is never more than the price. A share of
   100%, or one whose price isn't known, is the visit itself.
2. **The rule says where the price is** (`cancelRule.price`): what the booking cost, else what its length
   costs. So a session a pass paid for has a price to take a share of.
3. **How it is paid follows how the booking was paid.** From a pass or plan: the session goes back and the
   charge waits for the next payment (ADR 2201). By card: the rest goes back to the card, once a person
   approves it, as any refund (`returnsTo: "payment"`). To be paid at the business: the charge is what they
   owe there. Paid at the business outside the app, or let off: there is nothing to take a part of, so a
   step that costs a part keeps the payment, and that is what is said.
4. **A step's time is minutes before, or a clock time so many days before**, on the one to one itself. A
   step with no time does not apply.
   A window's number may name a field read `first` for this: the clock time stands in place of the
   minutes, and the minutes themselves are still read as they are at the one to one's location (ADR 2280).
5. **Moving has its own limit**, or follows the free cancel time when none is set.
6. **The cost is told before booking too** (`misses.terms`), by the same reading, and the screen sends the
   cost it showed, as in ADR 2240.
7. **Steps are kept on the one to one and only a person changes them.** Empty means what it meant before:
   free until the late limit, then it uses the session.

## Consequences

- Nothing changes for a business already running until it saves a step.
- No migration. The fields are the pack's, and an older release reads the first step as "uses the session".
- A missed one to one uses the session as before. It has no fee of its own.
- A refund to a card needs a person's yes, so the member reads that it is on its way, not that it arrived.

## Not done

A step for one plan only, and steps for rooms. A room can declare them the same way.
