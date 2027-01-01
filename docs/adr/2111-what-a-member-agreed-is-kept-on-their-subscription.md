# ADR 2111: What a member agreed is kept on their subscription, and the host makes the move

Status: accepted, 2026-12-25 (stage 151; [the spec](../stages/151-plan-prices.md)). Builds on ADRs
[0485](0485-recurring-billing-the-provider-runs-the-schedule.md) and
[0530](0530-plan-changes-upgrade-now-downgrade-next-period.md), and
[2110](2110-a-plans-prices-are-records.md).

## Context

A price has a length and may move to another. A business changes its prices, and a member's agreement
must not change with them. Stripe can move a subscription by itself with a subscription schedule.
The schedule would then be a second place that says what was agreed, and a subscription with one
attached refuses other changes.

## Decision

1. **The start writes the agreement on the checkout, and the subscription keeps it**: the amount, how
   often (`interval` and `interval_count`), the contract's last moment (`committed_until`), and the
   price it moves to with its day (`moves_at`, `then_*`). Editing or deleting a price later changes
   nothing for anyone who has joined.
2. **The contract runs from the day they join, or from the end of a free trial**, counted in the
   business's calendar. A length in payments runs from the first full payment. A price that moves
   brings the contract of the price it moves to, from the day it moves.
3. **A read must show the count as well.** $50 every month does not pass for $50 every 3 months:
   another amount, currency, unit or count is a change made at the provider, flagged as before.
4. **The host moves a price, with no schedule at the provider.** The cron looks every 5 minutes and asks when the date is
   near. When the date falls inside a period, it first asks that the next payment be for the days left
   only. Once that is paid, it asks for the new price from the date, on its own cycle. One
   `core_subscription_change` of kind `move` carries both steps and is followed from verified reads,
   as a plan change is.
5. **A move waits** while the subscription is failing or paused or has another change open, and is
   dropped when it is ending. If the date passes meanwhile, the new price starts at the end of what
   is paid.
6. **A lost or refused ask is made again an hour later.** Staff are told the first time it is refused.
7. **A plan change never brings a contract's end forward.** The later of the two dates holds.

## Example

$14 every 2 weeks for 7 weeks, then $50 every 2 weeks: $14 on days 1, 15 and 29, $7 on day 43 for the
week left, and $50 on day 50 and every 2 weeks from there.

## Consequences

- The provider's own page shows the first price only. The member sees every figure on the plan page
  before going there.
- A move needs the host to be running near the date. A host that was down makes it late, and nobody is
  charged twice.
- What a contract means for leaving early is not decided here: a member cancels as before until piece
  21 of the gym app plan.

## Not done

Stripe's subscription schedules for prices. They stay in use for pauses only
([ADR 0531](0531-staff-pause-a-membership-for-a-set-time.md)).

## Amended 2026-12-25 (stage 161)
A price with its `contract` switch on binds the member for its length also when it moves to another price,
and a price can stop ([ADR 2211](2211-a-contract-ends-by-carrying-on-moving-or-stopping.md)). When
somebody leaves inside the period a price would move in, it doesn't move: the days they use are at the old
price.

**Amended 2026-12-25** ([ADR 2302](2302-an-offer-on-a-membership.md)): what a member agreed includes the
offer or the price for some people it was made with, and what the price is after. A first-payments
offer is a move of price kept here; one that stands on something is worked out again for each payment.

## Amended 2026-12-25: a birthday moves a plan too (stage 163, [ADR 2233](2233-a-child-too-old-for-their-plan.md))
The host's move by itself also takes a plan's holder to another plan and price on the birthday they
grow out of theirs, as the family was told beforehand. It reads what was told, not the plan as it is
that day.

## Note, 2026-12-25: the first payment may wait (stage 177)

[ADR 2373](2373-the-first-payment-waits-for-the-day-they-can-train.md) uses the same ask to start a
membership whose holder could not train when they joined, and counts everything agreed from that day.

## Amended 2026-12-26 (stage 188)

The price kept on a subscription can now change without the member choosing it, only through a new price
they were told of first (ADR [2481](2481-a-new-price-for-people-who-have-joined.md)).
