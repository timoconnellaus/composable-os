# ADR 2450: Told when there is one to be had

Status: accepted, 2026-12-26 (stage 185). Amends ADR
[0550](0550-timed-moves-and-a-cancel-that-races-a-booking.md) (timed moves). Builds on ADRs
[0430](0430-capacity-is-refused-by-the-database.md) (places), [0590](0590-routine-mail.md) (messages) and
[0680](0680-the-stock-behaviour.md) (stock).

## Context

Somebody finds the large hoodie sold out and wants to know when it is back. Somebody else wants to
know when a full event has a place. Both ask once and are told once. A hook on every write that can
free one (a return, a count, an order that ran out, a refund, a bigger room) would miss the next way
somebody adds, and would put everybody who waits in the batch of one sale.

## Decision

1. **The ask is a record** of the pack's own object: one Person and one thing, `unique` while it
   waits, made and taken back by the customer through their own scope. No new table.
2. **The host tells it by a timed move.** `states.after` has a new condition, `ifFree: { of, in? }`:
   `of` is the relation to a thing with `stock` or a `capacity`, and the move is due while that thing
   has one left. `in` names the states the thing has to be in. `at` may be left out with it.
3. **The minute step looks, nothing calls it.** It reads the counter every sale and booking already
   goes through, so every way of getting one back counts, those nobody has written yet included.
4. **It waits as long as it takes.** The 14 days a timed move looks back do not bind one with `ifFree`.
5. **The words are the pack's routine mail**, sent when the record enters the told state. A pack that
   wants to tell people again has them ask again.

## Consequences

- People are told within about a minute. Everybody who waits is told, not only as many as there are
  left: it is news, not a place kept. A place that must be offered in turn is a waitlist.
- A thing that comes and goes inside one minute tells nobody.
- A thing that is not counted always has one, so whoever asked about it is told at the next step.

## Proof

`packages/core/test/attendance-platform.test.ts`, "told when there is one to be had": nothing while
it is full or not open, however long; once when one is free; a relation to something without a number
is refused at the contract check.
