# ADR 2231: A parent buys, and the child holds it

Status: accepted, 2026-12-25 ([stage 163](../stages/163-parents-and-children.md)). Amends ADRs
[0487](0487-the-payer-and-the-holder.md) and [0540](0540-the-family-link.md), which kept a holder
other than the payer for staff.

## Decision

1. **A customer may name a holder**: a child linked to them now (`subscription.start
   { holderPersonId }`, `order.start { forPersonId }`). Anyone else is not found, as if they were not
   there. The batch carries the link's guard, so a link ended a moment before cannot be bought
   through.
2. **What is bought is the child's**: the plan, the pass, their uses, their ages, their signature.
   **What it costs is the parent's**: the card, the payment history, the emails about payments.
3. **An order keeps who it was for** (`core_order.for_person_id`), so what is granted goes to the
   child. Erasing the child takes the name off the order and leaves the parent's payments.
4. **Each child's plan is its own charge.** Two charges on one day are two lines, never one sum.
5. **The child is the one who joins** (ADR 2200): their joining fee is theirs, whatever plan the
   parent has, and a parent who pays for a child's year at once has not joined themselves. A price
   asked before buying names the child too (`subscription.quote { personId }`, `order.quote
   { forPersonId }`), so what is shown is what is taken.

## Consequences

- Only one of two parents pays a plan. The other sees that the child has it, and not what it costs.
- A visitor with no account signs in before they buy for a child: there is no link to go by.

## Amended 2026-12-26 (stage 167, [ADR 2271](2271-the-adults-place-is-made-with-the-childs.md))

An order for a child's class pays for their adult's place too, where the class wants one: two lines on
one order, the second held by the parent.
