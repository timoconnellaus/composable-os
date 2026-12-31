# ADR 2201: An amount waits for the person's next payment

Status: accepted, 2026-12-25 (stage 160; [the spec](../stages/160-joining-fees-and-late-payments.md)).
Builds on ADRs [0485](0485-recurring-billing-the-provider-runs-the-schedule.md) and
[0486](0486-an-order-per-paid-period-and-its-refund.md). Settles stage 32's decision 7 and question
15, option (c).

## Context

A business wants to add a late cancel fee, a lost key or a failed payment fee to what a member pays
next. The host stores no card and charges none (ADR 0485), and that must stay true. Whoever is
charged must be able to see it first, and the same thing must never be charged twice, however often a
webhook is delivered.

## Decision

1. **One row for each amount** (`core_pending_charge`): the person, the amount, the words they read,
   whether a rule or staff added it, and an `occasion` that is unique when a rule adds it. A second
   ask for the same occasion answers with the first row.
2. **The row is written first. The minute cron then gives it to the provider** as an invoice item on
   the subscription whose payment comes soonest, with the row's id as the idempotency key and in its
   metadata. The provider adds it to that subscription's next invoice. A charge nobody wrote down
   here can therefore not be asked for.
3. **It is taken when the invoice is paid.** The order made from the invoice has a line for it, and
   the same batch marks the row taken. A trigger lets a row settle once.
4. **It can be taken off until it is on an invoice.** A row being given to the provider at that moment
   is refused for a moment, because nobody knows yet whether the provider has it.
5. **Someone with no payment coming gets an ordinary order**, owed from now and with no expiry.
6. **When the subscription ends first**, the hourly job moves what still waits to the person's next
   other payment, or makes it an order.
7. **The person sees it before it is taken**: `owing.get` answers the next payment, its day, the plan
   and each line. An amount is at most 1,000.00.

## Consequences

- Any later rule (late cancels, missed classes) calls `addPendingCharge` with its own occasion. It
  does not talk to the provider.
- Tax follows the subscription's plan. An amount added to an order is taxed as an order's line.
- If the provider will not take a row for a day, admins are told. Nothing is lost: the row waits.
- Migration 2400 only adds. The release before it reads none of it, so a rollback is safe.

## Not done

Money off a next payment (a negative amount) and paying one amount in several parts.

## Note, 2026-12-25: the first rule that uses it (stage 164)

A late cancel's and a no-show's fee is added with the rule `cancel_rule`, its occasion the booking and the
moment it was missed ([ADR 2242](2242-settled-once-and-taken-back-whole.md)).

## Amended 2026-12-27 (stage 162)
A pause's fee waits on a subscription that is paused, and is given to the provider before it starts
again ([ADR 2222](2222-a-pauses-fee.md)).

## Amended 2026-12-31 (stage 189)
An amount can also come off the next payment: `addCharge` takes `off`, for a reward
([ADR 2491](2491-a-reward-on-a-next-payment.md)). It is kept in `core_payment_off`, never here, and staff
can't add one by hand.
