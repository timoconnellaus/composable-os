# ADR 2113: A plan paid once, upfront, is an order

Status: accepted, 2026-12-25 (stage 151; [the spec](../stages/151-plan-prices.md)). Builds on ADRs
[0427](0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md),
[0510](0510-what-a-subscription-grants.md) and [2110](2110-a-plans-prices-are-records.md).

## Context

A year paid at once renews nothing. As a subscription it would have to be stopped after its first
period, and one missed stop charges a person for a second year.

## Decision

1. **A price paid `once` is bought with an ordinary order**, whose line names the price (`price_id`)
   and how long it gives (`lasts`, `lasts_unit`). There is no subscription, so nothing can renew.
2. **Paid, it gives what a subscription to the plan gives**: the host makes the plan's granted record
   for the order's Person, running from the payment until its length is over.
3. **It ends by itself.** The record's `until` stops it being spent at that moment, and the
   cron, within 5 minutes, moves it to its ended state.
4. **Refunded in full, it ends at once**, in the refund's batch.
5. **It passes the checks a subscription's start passes**: the plan and price on sale, visibility and
   the agreements asked at the plan's points.
6. **Its order carries the period it is for** (`period_start`, `period_end`), and a plan declares
   its money as earned over the period.
7. **No discount code or staff discount is taken on it**, as none is on a subscription's start.

## Consequences

- It is refunded, taxed and counted as every order is.
- It is not in the "Recurring revenue" numbers, which count subscriptions.
- The platform keeps the period on the order, but has no report yet that spreads an amount over it.
  When one is built it reads these two dates.
- A later check on who may buy a plan (age, hold) is called for an order's line with a `price_id` as
  well as for a subscription's start.

**Amended 2026-12-25** ([ADR 2302](2302-an-offer-on-a-membership.md)): an offer on memberships may take
money off a plan paid once upfront too, as an adjustment on its order, and who can have the plan and
its price is asked when the order starts ([ADR 2300](2300-one-rule-for-who-can-have-something.md)).
