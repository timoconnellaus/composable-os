# Stage 151: Plan prices, how often and how long

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0485](../adr/0485-recurring-billing-the-provider-runs-the-schedule.md),
[0486](../adr/0486-an-order-per-paid-period-and-its-refund.md), [0489](../adr/0489-one-free-trial-per-person-per-plan.md),
[0510](../adr/0510-what-a-subscription-grants.md), [0511](../adr/0511-the-memberships-pack-and-passes.md),
[0530](../adr/0530-plan-changes-upgrade-now-downgrade-next-period.md), the skills `product-gym` and `write-extension`; code:
`packages/core/src/subscriptions/`, `packages/core/src/orders/`, `packages/gatekeeper-payments/`,
`packs/memberships/`.

Status: **spec agreed (owner, 2026-12-25)**. The owner agreed the gym app's pieces and their
drawings; this is piece 11. The agreed screens are in `.kim/mockups/gym/plan-prices/`.

## Goal

A plan today has one price, paid every month. Gyms charge every week, every 2 weeks, every 4 weeks,
every month, every 3 months, every year or once upfront, with a contract or without, and often at a
low price for the first weeks. After this stage a plan has as many prices as the business wants, the
member picks one and sees everything they will pay before they pay it, and nobody who is a member
today is charged a cent differently.

## What a business can do

1. Give a plan several prices. A price is an amount ($0 is allowed), how often it is paid and how
   long it lasts: no contract, or a number of weeks, months or payments.
2. Sell a plan paid once, upfront. It gives the membership from the day it is paid until its length
   is over, and ends by itself.
3. Have everybody pay on one day, for the whole business or for one plan: a weekday for prices paid
   by the week, a date for prices paid by the month. The days until the first shared day are charged
   by the day, or as a full payment.
4. Let a short price move to another price of the same plan by itself ("3 payments of $14, then $50
   every 2 weeks").
5. Hide a price. Members see "Contact us"; staff can still sell it.
6. Put a price on sale from a date and until a date, and choose the order prices and plans are shown
   in, and the group a plan is listed under.

## Rules, all the host's

- Everything a member agreed is frozen on their subscription when they join: the amount, how often,
  the contract's last day and the price it moves to. Changing or deleting a price later changes
  nothing for them.
- A price read back from the payment provider that is not the one agreed, amount, currency, unit or
  count, is flagged to staff and moves nothing, as before.
- The provider runs each schedule. The host never charges a card; it asks for a change and moves only
  when a verified read shows it.
- A move to the next price is the host's, at the agreed date. When the date falls inside a period, the
  last payment at the old price is for the days left, and the new price starts its own cycle on the
  date.
- Changing to a price paid at another time (every 2 weeks to every month) takes effect when what is
  already paid runs out. Between two prices paid alike, an upgrade is charged now and a downgrade
  waits, as before.
- A contract's last day never gets earlier by changing plan.
- A price that moves to another is for joining only: a running membership is not changed to it.
- An upfront plan is an ordinary order, so it is refunded, taxed and counted as any order. It passes
  the same checks as a subscription's start: the agreements, and what later pieces add there.
- The upgrade gives every plan that has a price of its own one price, that amount every month with no
  contract. No subscription is touched.

## The screens

- **The plan editor** (staff, an editor with a preview): name, what it includes, prices, the payment
  day, the ages it is for (04), and a phone beside it showing what members see. Save draft, or Put on
  sale. A place is left for what later pieces add: a joining fee (20), notice and leaving (21),
  pausing (22), locations (28), who may have a price (30).
- **Plans** (website) and a plan's own page: its prices as choices, what is paid, how often, the
  contract, and what is paid today. The phone app shows the same and sends the member to the website
  to join.

## Starting values

Paid every 2 weeks; no contract; payment day is the day each member joined; a price paid every 2 or 4
weeks is shown as a week's worth.

## Acceptance criteria

Each is a test.

1. One plan at $54 every 2 weeks for 12 months and $64 every 2 weeks with no contract, on the fake
   provider: six periods each, one order a period, no flag.
2. $14 every 2 weeks for 7 weeks, then $50 every 2 weeks: three payments of $14, one of $7 for the
   last week, and $50 from day 50 on its own cycle, with no flag. The member sees all four figures
   before paying.
3. Monthly members from before the upgrade: the same amount on the same dates, the same orders.
4. Every 3 months reads back from Stripe's shape as every 3 months; every 1 month of the same amount
   does not pass for it.
5. An upfront year is one order, gives the membership to the date, is earned over the year in the
   finance report, and ends by itself. Refunded in full, it ends at once.
6. A shared payment day charges the first part by the day, or in full.
7. A price a member cannot see cannot be bought by naming its id.

## Not here

Joining fees (piece 20), notice, leaving and pausing (21, 22), prices by location (28), who may have a
price (30). A payment day that falls on a weekend or holiday is not moved: the provider does not offer
it for a subscription's own schedule. A member still cancels a membership with a contract as they do
today; what a contract means for leaving is piece 21.

## Not tested

Nothing here has run against a real Stripe account. No gym uses it until the runbook
([`docs/subscriptions-stripe-runbook.md`](../subscriptions-stripe-runbook.md)) has been run in test
mode.

## Status

- **Step 1** — built — PR #1319 — Plan prices, in the host, the
  payments gatekeeper, the Memberships pack and its screens (issue #1166). Migration 2310, ADRs 2110
  to 2113. Criteria 1, 2, 4 and 5 are tests in `apps/runner/test/plan-prices.test.ts` (the real
  gatekeeper on the fake provider), 3 in `packages/core/test/plan-prices-upgrade.test.ts`, 6 and 7 in
  core's plan price tests, and Stripe's shapes in
  `packages/gatekeeper-payments/test/subscription-prices.test.ts`.

What the build settled or left:

- **Criterion 5, the finance report.** An upfront plan's order carries the period it is for and the
  plan declares its money as earned over it. The platform has no report that spreads an amount over a
  period yet, so nothing shows a year earned month by month. The recurring revenue numbers count
  subscriptions only.
- A shared payment day is at least 49 hours ahead, since the provider refuses less. Someone joining
  closer to it than that pays for the days until the one after.
- The phone app's plans screen (`memberships-native-plans`) is built and drawn, and no app route opens
  it yet: the member app's Account tab places it.
- Saving a plan needs the permission `memberships:plans` (admins and members have it; an admin can
  give it to a coach). An assistant's save waits, whole, for a person to approve.
- The ages a plan is for (ADR 2041) are asked for an upfront price as for a repeating one. Being on
  hold (ADR 2060) stops bookings and the door, not a purchase, and that holds for both too.
- The runbook's part 9 has not been run. No business sells these prices until it has.
