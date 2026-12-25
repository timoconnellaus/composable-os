# ADR 2153: A refund goes back where it came from

Status: accepted, 2026-12-25 (stage 155). Amends
[ADR 0429](0429-payments-gatekeeper-verified-events-and-refunds.md) (what `order.refund` sends) and
follows [ADR 0691](0691-staff-discounts-orders-discount-the-limit-and-approval-above-it.md) (a limit, then approval).

## Decision

**`order.refund` puts each part back.** The card's part first, through the provider and an
approval as before; then credit's part, back onto the credit it came from at once, with its old last
day, or a new one if that has passed. This holds when an order is refunded in two goes. When an
assistant asks, only the card's part is asked for; a person puts the credit back.

**Money can be given back as credit only when the person agreed.** `order.refundAsCredit` takes
`agreed: true`, is for a person with `orders:refund` and never an assistant. Money back is the
person's right, so there is no default to credit and no rule turns one into the other yet.

**Giving credit has a limit.** `credit.give` needs `orders:discount` and a reason. A member of staff
gives up to the setting ($50.00 to start) in 30 days, all their gifts added up, so one gift split in
three meets the same limit. Over it, the gift waits for an
admin, and only an admin can approve it: whoever asked cannot. Two gifts at once are judged
again as they are written. Gifts an admin approved do not count.

**The reason is for staff.** The person sees "Added by the team", never the reason.
