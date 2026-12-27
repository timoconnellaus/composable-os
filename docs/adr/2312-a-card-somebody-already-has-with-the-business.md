# ADR 2312: A card somebody already has with the business may be used with one press

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 171 step 1). Adds to ADRs
[0429](0429-payments-gatekeeper-verified-events-and-refunds.md) and
[0485](0485-subscriptions-in-core.md).

## Context

A member who pays for a plan by card has given that card to the business, at the payment provider. Typing
it again to pay for a sauna is a chore. Charging it without asking would be worse.

## Decision

1. **Only a card they gave when they started a plan.** The host finds it from the subscription the
   signed-in person pays for. Nothing new is ever saved, and nobody is offered a parent's card or anyone
   else's.
2. **The app sees its brand and last four digits**, asked of the provider each time and kept nowhere.
3. **Two steps, so nothing is charged by surprise.** `order.payInApp` prepares the payment and moves no
   money. `order.chargeSavedCard` takes the amount the person was shown and refuses any other.
4. **At most one charge.** Asking again reads what the first one did.
5. **The provider's verified event books it**, as with every other payment. The answer to the charge only
   says what to show.
6. **Declined is "That card didn't work. Try another."** The place is still held and the payment page is
   there.
7. **Not offered while tax is added at checkout.** The provider works the tax out on its page, so the
   amount on the button would be wrong.

## Considered

- **Saving the card from a payment made in the app.** Rejected for now: it needs asking first, and a place
  to take it off again.

## Consequences

- With Stripe the webhook must send `payment_intent.succeeded` for these payments to book anything
  ([`docs/payments-stripe-runbook.md`](../payments-stripe-runbook.md), part 2).
- The card and the charge have only been tried against the fake provider.
