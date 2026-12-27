# ADR 2213: A plan may start on a later day than somebody joins

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Builds on ADR [2112](2112-one-payment-day.md).

## Decision

1. **`subscription.start` takes `startsOn`**, a day within the limit the business set (30 to begin with,
   0 for today only). The quote says the first and last day that can be chosen.
2. **The provider holds it as free days** until noon on that day, as it does before a shared payment day
   (ADR 2112). Joining fees are taken when they join. The first payment is on the day.
3. **What the plan gives starts that morning.** A contract, a price that moves and a free trial all count
   from that day.
4. **The first day is at least 49 hours ahead**, which is the provider's own limit. Sooner than that,
   they start today.
5. **Leaving before it starts** costs nothing.

## Consequences

- The subscription reads as `trialing` until the day, as one waiting for a shared payment day does.
  `starts_at` says which it is.
