# ADR 2432: The buyer says the amount only where a thing asks for one

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 183 step 3). Amends ADR
[0427](0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md).

## Context

A gym runs events people pay what they like for, and free ones that raise money for a cause. The order's
input had nowhere to put an amount, on purpose: a price a buyer can send is a price a buyer can change.

## Decision

1. **A thing says it takes an amount.** `sellable.payWhatYouLike` names the fields: `on`, `least`,
   `suggested` and `cause`. A line's `amount` is refused (`amount_not_asked`) for anything else.
2. **The host holds it.** It is at least the `least` and at most 10,000 of the currency's major unit, and it
   is kept on the line like any price. Said nothing, the line costs what is suggested, else the price.
3. **Somebody with a price of their own still pays that.** A free ticket for people on a plan stays free.
4. **A gift is a line of its own**, "Gift to" and the cause, in its own finance category. Money off never
   touches it and it is not taxed.
5. **A gift stays given** when somebody gives their place up. It goes back only when the business calls the
   event off and nobody is left on the order.

## Considered

- **One amount for the ticket and the gift.** Rejected: a receipt has to say what was given, and a gift
  has another tax treatment.

## Consequences

- ADR 0427's rule becomes "the host prices every line, from the record or within the record's limits".
- Whether a gift can be claimed on tax is the business's to say. Nothing here says it can.
