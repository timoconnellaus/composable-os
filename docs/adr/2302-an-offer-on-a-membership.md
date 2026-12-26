# ADR 2302: An offer on a membership

Status: accepted, 2026-12-25 (stage 170). Does step 6 of [stage 34](../stages/34-offers.md) for joining, and
amends its decision 6 for families. Builds on
[ADR 2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Context

Stage 34 planned a coupon at the payment provider for so many periods. The provider would then hold a
price the host only expects, and could not follow a family whose first child leaves.

## Decision

1. **The host keeps the price.** What a membership is charged is worked out by the host and asked of the
   provider as a plain price. The deal is a row beside it (`core_subscription_deal`): the offer or the
   price, the usual price, and what it stands on.
2. **"The first so many payments"** (1 to 12) is a price that moves on a date, as a contract's end does. **Free first
   payments** are free time: the first charge is the day they end. A code with no number given is for
   the first payment.
3. **An offer that stands on something** (a family, proof, another plan) lasts as long as that does. It is
   looked at once a day for the next payment. This is what changes stage 34's decision 6: a standing
   discount on a membership, for these only. A price for some people that moves by itself after so many
   payments is not looked at again: it was agreed whole, and moves on its own day.
4. **Families.** The second, third and later child on a plan get the percentages the business sets. The
   first to join pays the usual price. When one leaves, the others move up and are worked out again
   from their next payment.
5. **Nobody is charged more without being told.** A higher price is emailed to whoever pays, with the date
   and both amounts. With under three days to go it waits for the payment after, unless they were told
   in time that the proof it stands on would end by then. If it then stays after all, they are told that.
6. **One deal.** Of the code and every offer that fits, the one that saves most over the first year wins;
   a tie goes to the one with no code. A price for some people takes no offer on top. The receipt
   names the one used.
7. **Something free** is given when they pay: a pass is granted by the host, anything else is written on
   the sale for staff to hand over. On an order that belongs to nobody yet it is given once staff say
   whose it is. It is void when the order it came with, or a membership's first payment, is refunded
   in full.
8. **What they are shown is what they pay.** `subscription.quote` and starting use the same function, and
   every payment after is that row's. Screens show the usual price crossed out and what follows:
   "$14.00 every 2 weeks for 2 payments, then $50.00".
9. An offer with nothing chosen under "On" does not touch memberships, so offers a business already had
   change nobody's membership.
10. Changing plan keeps a standing offer that still fits and drops a first-payments one.

## Consequences

- An offer never takes anything off a joining fee (ADR 2200): not one that applies by itself, not a code
  put in later. Offers that do are left for their own change.
- Not run against the real payment provider: the fake provider only. Part 9 of
  `docs/subscriptions-stripe-runbook.md` must be run in test mode before a gym sells with an offer.
