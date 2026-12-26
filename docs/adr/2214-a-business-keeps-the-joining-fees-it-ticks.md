# ADR 2214: In the cooling-off days a business keeps the joining fees it ticks

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Amends [0647](0647-cooling-off-a-new-member-ends-it-for-a-full-refund-a-person-approves.md).

## Decision

1. **A joining fee has a `kept` switch**, off to begin with. It is kept with the fee when they join, so
   ticking it later changes nobody.
2. **The refund is what was paid less the kept fees**, on the subscription's first order. Every other
   payment goes back whole, as before.
3. **The member reads both amounts before they confirm**: what comes back and what doesn't.
4. **The refund owed carries its amount**, so a refund staff already made by hand is taken off it.

## Consequences

- A gym that keeps a $4.99 fee of its own from the refund makes it a joining fee and ticks it.
- With no fee ticked nothing changes.
