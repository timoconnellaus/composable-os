# ADR 2491: A reward on a next payment

Status: accepted (stage 189). Amends ADR [2201](2201-an-amount-waits-for-the-next-payment.md) (an amount added to a
next payment is more than nothing).

## Context

Credit does not pay for a membership (ADR 2150), and "$30.00 off your next payment" and "four free weeks" are
what gyms promise.

## Decision

1. **A reward is a row** (`core_reward`), written once for each occasion and then carried out. Asking twice
   carries it out once.
2. **Money off is an amount below zero on the next payment**, through the call that adds a charge
   (`addCharge`), marked `off`. It is named by its own id, so a lost answer adds nothing twice. It is never
   more than the payment: what is left waits for the one after.
3. **The payment's order says the usual price and what came off it**, as an adjustment of the kind `referral`.
   So the period is paid as agreed, and is not flagged as paid less.
4. **Free time moves the next payment date**: the same price from the later day (`changeSubscription`, next
   period, `startsAt`). The day it moves to is written before the provider is asked, so asking again moves it
   no further. It is done when the provider's own event shows the new day. The member keeps their plan until
   then.
5. **No payment coming: it becomes credit.** Free time with no membership to add it to is let go, and staff see
   that.
6. **Taking it back** is a person's act with a reason. Money off comes off until it is on a payment, and credit
   as far as it is unspent. Free time that has moved a payment is not taken back.

## Consequences

- Somebody on a shared payment day moves off it by the free weeks.
- Stripe has not been asked in its test mode: the runbook says how to check both.
