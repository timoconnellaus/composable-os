---
title: "Joining fees and late payments"
description: "Fees taken with the first payment, an amount added to someone's next payment, and what happens when a payment fails."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Fees taken with the first payment, an amount added to someone's next payment, and what happens when a payment fails.


## What it is for

A business charges a fee when somebody joins, adds an amount to what a member pays next (a late
cancel, a lost key), and needs to know when a payment fails. The member sees every amount before it is
taken. When their card is refused they are told at once, with a way to pay, and their bookings go on
hold after as many days as the business chose.

## Concepts

- **Joining fee**: a name and an amount, on a plan or on one of its prices, taken once with the first
  payment. Someone who moves between plans without a break is not charged it again.
- **Waiting charge**: an amount for one person that waits for their next payment, added by a rule or by
  staff. It can be taken off until it is on a payment. Someone with no payment coming gets an order to
  pay.
- **Owed**: a plan's payment that failed, or an order nobody has paid that is owed.
- **On hold for money owed**: worked out by [On hold](/capabilities/on-hold/) from what is owed and the
  days the business set. It ends when the money arrives.

## How the pieces fit

- The payment provider keeps the card, charges it and tries it again. The host never charges a card.
- A plan's object names its fees with `recurring.joiningFees`
  ([`sellable`](/reference/behaviours/#sellable)). `subscription.quote` says them before anyone pays,
  and what was agreed is kept from the moment the payment page opens.
- `core_pending_charge` holds each waiting charge. The runner's minute step gives it to the provider,
  which puts it on the next invoice, and the order made from that invoice has a line for it.
- `core_owed_payment` holds each failed payment, one row for each invoice, until it is paid or staff stop
  asking for it.
- Every order's lines add up to what was paid, with the tax worked out as the plan's is.

## Main flows

- **Join with a fee.** The plan's page lists each fee and the total for today. The first payment takes
  them together.
- **Add an amount.** On a person's Payments tab staff choose Add an amount. A pack's rule calls
  `charge.add` with an occasion, so the same thing is never charged twice. An amount an AI asks for
  waits for a person to approve it.
- **A payment fails.** The person gets an email with the amount and where to pay it or change their card,
  and My account shows the same. If the business set a fee, it waits for their next payment.
- **See who owes money.** "Owes money" lists everyone, longest first, with how often their card was tried
  and a message to send. It needs `subscriptions:manage`.
- **Stop asking.** Staff can let a failed payment go, with a reason. The provider may still try the card.

## What is built

All of the above, with its settings in Settings → Orders. A business that has set none of them sends no
email, adds no fee and holds nobody. It has run on the pretend payment provider only, never on a real
Stripe account. A fee for a failed payment is off to start, and a business should check that it may
charge one. Not built: ending a membership that stays unpaid, paying in parts, and the message as a text
or a phone alert.


## Reference

Generated from the code:

- [Operations](/capabilities/late-payments/operations/)
- [Permissions](/capabilities/late-payments/permissions/)
- [Behaviours](/capabilities/late-payments/behaviours/)
- [Screens](/capabilities/late-payments/screens/)
- [Decisions](/capabilities/late-payments/decisions/)

The specification is stage 160's, [160-joining-fees-and-late-payments.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/160-joining-fees-and-late-payments.md).

This page is [owing/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/owing/docs/overview.md), written by hand beside the code.
