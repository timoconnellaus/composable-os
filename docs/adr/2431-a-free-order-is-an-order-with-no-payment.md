# ADR 2431: A free order is an order with no payment

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 183 step 1). Amends ADR
[0427](0427-orders-are-priced-by-the-host-and-paid-only-by-a-verified-payment.md).

## Context

An event that is free, or free for members, still has places, a list of who is coming, a confirmation and
a way to pull out. The host refused every order that came to $0.00, so a discount or a mistyped price
could never give something away.

## Decision

1. **What is free is bought with an order of $0.00.** Places, limits, ages, agreements, the ticket and the
   confirmation all come from the order, so a free event has them with nothing written twice.
2. **Only what says it may be free.** `sellable.mayBeFree` is `true`, or `"members"` when only the member
   price may be nothing. An order comes to nothing only when each of its lines is free in that way. Money
   off never brings an order to $0.00, and a delivery option may cost nothing beside free goods.
3. **It is confirmed at the pay step, with no payment.** `order.checkout` and `order.payInApp` mark it paid
   at once and send the buyer back. No payment is written, no card is asked for, and a business with no
   payment account can do it. *Amended 2026-12-26 (stage 185):* the desk has no pay step, so there
   `order.useCredit` finishes one that comes to nothing. It spends no credit and writes no payment.
4. **It is not money.** Reports read payments, and there is none.

## Considered

- **A claim of its own, beside orders.** Rejected: it needs its own holds, tickets, confirmation, refund
  rules and list of people, and a member with one free ticket and one paid one would have two things to
  give up.

## Consequences

- ADR 0427's rule changes from "never $0.00" to "$0.00 only when each thing on it may be free". The
  database already allowed a total of nothing, so nothing in it changes.
- Paid still means a verified payment for anything that costs money.
