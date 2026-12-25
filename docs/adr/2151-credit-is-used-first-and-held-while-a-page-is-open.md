# ADR 2151: Credit is used first, and held while the payment page is open

Status: accepted, 2026-12-25 (stage 155). Amends
[ADR 0427](0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md) (what a
payment page asks for) and [ADR 0694](0694-an-order-paid-another-way.md) (its second door is
reached by credit). Follows [ADR 0691](0691-staff-discounts-orders-discount-the-limit-and-approval-above-it.md).

## Context
An order can cost more than the credit someone has. The card pays the rest on the provider's page,
which may stay open for an hour or never be paid. The credit must not be spent twice meanwhile, and
must come back if the page is not paid.

## Decision

**Checkout holds, payment spends.** `order.checkout` writes a `hold` for what credit pays and opens
the page for the rest. The page remembers the credit it was opened with
(`core_order_checkout.credit`), and the database refuses a page for any other amount. When the
verified payment arrives the host writes a `release` and a `spend` and a payment of method
`stored_value` in the same batch. When the order is cancelled or expires, the hold is released.

**When credit covers it all** there is no page: the order is paid at once and the answer's `url` is
where the buyer was going.

**Credit is used unless the buyer says no** (`credit: false`). It never leaves less for the card than
the provider can charge.

**Whose credit.** A signed-in customer's own; for a class booked for their child, the child's first
and then theirs. A guest's token opens an order, never anyone's credit. At the desk a person with
`orders:payments` uses the order's person's (`order.useCredit`). An assistant never spends it.

**Not for** a plan (its next payment is another piece), an invoice or a gift card.

**`order.toPay`** answers what a checkout would charge before it is opened, by the same functions.
One shared step (the `web-pay` block) shows it at every checkout. With no credit and no gift card in
use it opens the provider's page at once, as before.

## Consequences
- A client app without the step still works: credit is used first and the page asks for the rest.
- Tax worked out by the provider covers the card's part only. An accountant should be asked before
  a business that charges tax at checkout sells gift cards.
- In the phone app, credit is seen and gift cards are added; paying is on the website, as it was.
