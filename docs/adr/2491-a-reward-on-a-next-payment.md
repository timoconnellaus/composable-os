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
   no further. It is done when the provider's own event shows the new day in a period that began before the old
   one ended: a renewal they paid for may end on the same day. The member keeps their plan until then.
   **The plan is looked at again before each ask.** While another change to it is open, or its price is about
   to move, nothing is asked, and an approval still waiting is withdrawn once the plan has changed or renewed.
   A change of plan or a pause waits a few minutes (`reward_busy`) while the provider may have the free time.
   **A new price somebody is told of (ADR 2481) and free time take turns**, as the message names a payment and
   free time moves them all. From the moment the message is on its way, free time waits until the new price has
   started. While free time is being added, they are told of the price the day after it is done.
5. **No payment coming: it becomes credit.** Free time with no membership to add it to is let go, and staff see
   that.
6. **Taking it back** is a person's act with a reason. Money off comes off until it is on a payment, and credit
   as far as it is unspent. Free time is taken back while the provider doesn't have it: not asked yet, refused,
   or waiting for approval. The database refuses to take back a reward the minute's step took up meanwhile.
7. **Money off on a payment that wasn't made belongs to that payment.** It is used if the payment is made, and
   doesn't hold up money off the payments after it. It goes back on the reward once the plan is over and staff
   have stopped asking for that payment (`owing.writeOff`). An invoice voided at the provider tells the host
   nothing, so its money off waits in the same way.

## Consequences

- Somebody on a shared payment day moves off it by the free weeks.
- Stripe has not been asked in its test mode: the runbook says how to check both.
