# ADR 2200: Joining fees are records, taken with the first payment

Status: accepted, 2026-12-25 (stage 160; [the spec](../stages/160-joining-fees-and-late-payments.md)).
Builds on ADRs [0486](0486-an-order-per-paid-period-and-its-refund.md),
[2110](2110-a-plans-prices-are-records.md) and
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Context

A business may charge one or more fees when somebody joins: a joining fee, a key fee, an assessment.
Some are for every way of paying for a plan, some only for one price ("$75 with no contract, nothing
with a 12 month contract"). Until now the first payment was the plan's price and nothing else.

## Decision

1. **A fee is a record** (`memberships.fee`): a name, an amount, its plan and, if it is for one way of
   paying only, its price. A sellable object names the fees' object in `recurring.joiningFees`, as it
   names its prices, so any pack's plan can have them. At most 10 at one start.
2. **The host decides who pays them**, never a screen: `subscription.quote` says each fee, and the
   start works them out again. What was agreed is frozen on the checkout row (`fees`), so a fee
   changed while somebody has the payment page open does not change what they pay.
3. **They are taken with the first payment**, as one-off lines on the provider's own page. The first
   order has a line for each and one for the plan, with tax worked out the way the plan's is, and the
   lines add up to what was paid. An upfront plan's order gets the same lines.
4. **Moving between plans without a break is not joining.** Someone who holds a plan of the same
   object now, or did until less than a day ago, pays no fee. A plan change never asks for one, nor
   does a continuation from another platform. A child joining under a parent who is a member does
   join, because the question is about the person the plan is for.
5. **With a free trial the fee is taken today** and the trial covers the plan only. The page says so.
6. **Staff can leave one out for a person** (`leaveOutFees` on `subscription.start` and
   `order.start`, which needs `subscriptions:manage`). A customer who names one is refused.
7. **Fees are not on the public list of plans.** A fee can belong to a price the public may not see,
   so a plan's own page reads them from the quote.

## Consequences

- A renewal is never compared with the first payment, so a fee flags nothing.
- Fees have their own finance category, Fees, earned at the sale. Recurring revenue does not move.
- Deleting a price in the editor deletes the fees that were only for it.

## Not done

No staff screen starts a membership for somebody else yet, so leaving a fee out is an operation with
no button. Paying a joining fee in parts is not built.
