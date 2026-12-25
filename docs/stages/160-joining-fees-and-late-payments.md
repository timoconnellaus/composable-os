# Stage 160: Joining fees and late payments

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0485](../adr/0485-recurring-billing-the-provider-runs-the-schedule.md),
[0486](../adr/0486-an-order-per-paid-period-and-its-refund.md),
[1750](../adr/1750-a-members-own-payments-and-notice-on-cancel.md),
[2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md),
[2110](../adr/2110-a-plans-prices-are-records.md), the skills `product-gym` and `write-extension`; code:
`packages/core/src/owing/`, `packages/core/src/subscriptions/`, `packages/core/src/person-stops/`,
`packages/gatekeeper-payments/`, `packs/memberships/`.

Status: **spec agreed (owner, 2026-12-25)**. The owner agreed the gym app's pieces and their drawings;
this is piece 20. The agreed screens are in `.kim/mockups/gym/plan-prices/`. The card for a failed payment in
Settings was not drawn, so the owner agrees its picture
(`.kim/mockups/gym/plan-prices/built/settings-computer.png`) before this merges.

## Goal

A business can charge a fee when somebody joins, add an amount to what a member pays next, and decide
what happens when a payment fails. The member always sees an amount before it is taken, and always has a
way to pay and carry on. A business that is running today sees nothing change until it sets something.

## What a business can do

1. Give a plan joining fees, as many as it needs up to 10, each with a name and an amount, for the whole
   plan or for one of its prices. They are taken with the first payment, a line each.
2. Add an amount to a member's next payment, and take it off again until it is taken. Someone with no
   payment coming gets an order to pay.
3. Choose what happens when a payment fails: a fee, bookings on hold after some days, whether children
   are held too, whether it stops them getting in, and when staff are told.
4. See who owes money, how much, for how long and how often their card was tried, and write to them.

## What a member sees

1. Before they join: every fee, and the total for today.
2. In their account: the next payment with every line on it ("Next payment, Thu 11 Feb: $64.00 + $10.00
   late cancel").
3. When a payment fails: an email at once, and in their account what is owed with **Pay now** and
   **Change card**.
4. On hold for money owed: the amount and what to do about it. They can still open their account, pay,
   change their card and write to the business. It clears by itself when they pay.

## Rules, all the host's

- The provider keeps the card and does all charging. The host asks for an amount to go on a payment the
  provider was going to take.
- An amount is written down before the provider is asked, and is taken once, however often the provider
  calls back.
- Moving between plans without a break never charges a joining fee again.
- What a member agreed when they opened the payment page is what they pay.
- Every line on an order adds up to what was paid, to the cent, with tax worked out as the plan's is.
- In a family, what the payer owes holds the payer's own bookings. Children are held only if the business
  chose it.

## Starting values

For a new gym: no joining fee, no fee for a failed payment, on hold after 7 days, children not held,
getting in stopped as well, staff told after 14 days. A gym already running keeps today's behaviour.

## Acceptance criteria

Each is a test.

1. A $75 joining fee and $62 a fortnight takes $137 first, then $62.
2. $10 added on Tuesday is on Thursday's payment once, however often the provider calls back.
3. An amount taken off on Wednesday is not taken.
4. A member whose payment failed 8 days ago can't book and is told what is owed. They pay, and can book
   within a minute.
5. Every line adds up to the total, with tax.
6. Someone who changes plan without a break pays no joining fee.
7. A business that has set nothing sends no email, adds no fee and holds nobody.

## Not here

Ending a membership by itself when it stays unpaid, paying in parts, a different fee for each try, and
sending a debt to somebody else to collect. A late cancel's own fee is a later piece: it calls
`addPendingCharge`.

A fee for a failed payment is built and off. A lawyer has not looked at it, and the settings card says to
check first.

## Not tested

Nothing here has run against a real Stripe account. No business uses it until part 10 of the runbook
([`docs/subscriptions-stripe-runbook.md`](../subscriptions-stripe-runbook.md)) has been run in test mode.

## Status

- **Step 1** — in progress — branch `claude/project-thread-hl6b57` — Joining fees, amounts on the next
  payment, and what happens when a payment fails (issue #1175). Migration 2400, ADRs 2200 to 2203.

What the build settled or left:

- **A fee for one price only.** The drawing has fees for the whole plan. With two or more prices, the
  editor also asks which price a fee is for.
- **"Owes money" and the card on a person's page** were not drawn. They are made from the parts the
  screens beside them use.
- Leaving a joining fee out for one person is an operation (`leaveOutFees`) with no button, because no
  staff screen starts a membership for somebody else yet.
- **Pay now** opens the payment provider's page. In the phone app it opens the website, as every payment
  there does.
- The message about a failed payment is an email. Text and phone alerts are not built for it.
- A failed payment on the pretend provider has no page to pay on, so **Pay now** is not shown there.
- An amount is at most $1,000.00, and a failed payment fee at most $100.00.
