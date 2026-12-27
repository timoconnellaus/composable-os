# ADR 2211: A contract ends by carrying on, moving to a price, or stopping

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Adds to [2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Context

A price already had a length and could move to another price when it was over (ADR 2111). A price that
moves was not a contract: a two-week trial price moves too. A gym also sells a fixed term that ends by
itself.

## Decision

1. **A price has a `contract` switch.** With it on, its length binds the member also when it moves to
   another price. Without it a price that moves stays what it was: an introductory price.
2. **A price has a `stops` switch.** The subscription keeps the day as `stops_at`. The host asks the
   provider for that end one payment before it. A price can't both stop and move.
3. **The member is told before**, so many days as the business set, and half way through a contract that
   is hardly longer than that. Once for each contract. The email says what happens next and the price.
4. **Only staff keep a plan going that stops.** The member chooses a plan for after it.

## Consequences

- Prices made before this have neither switch. A length that did not move still binds, as it did.
- The day is kept on the row, so a sweep that is late by an hour still ends it on time.
