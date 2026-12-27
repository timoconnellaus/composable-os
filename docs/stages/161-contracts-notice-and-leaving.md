# Stage 161: Contracts, notice and leaving

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0485](../adr/0485-recurring-billing-the-provider-runs-the-schedule.md),
[0530](../adr/0530-plan-changes-upgrade-now-downgrade-next-period.md),
[0647](../adr/0647-cooling-off-a-new-member-ends-it-for-a-full-refund-a-person-approves.md),
[1750](../adr/1750-a-members-own-payments-and-notice-on-cancel.md),
[2110](../adr/2110-a-plans-prices-are-records.md), [2111](../adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md),
[2201](../adr/2201-an-amount-waits-for-the-next-payment.md), the skills `product-gym` and
`write-extension`; code: `packages/core/src/subscriptions/`, `packages/gatekeeper-payments/`,
`packs/memberships/`.

Status: **spec agreed (owner, 2026-12-25)**. The owner agreed the gym app's pieces and their drawings;
this is piece 21. The agreed screens are in `.kim/mockups/gym/plan-prices/`. Three things were not
drawn: the cooling-off sentence and line, choosing a start day, and staff's list of people who asked to
leave. Pictures of the built ones are beside the drawings, for the owner.

## Goal

A business says what happens when a contract ends, how much notice it asks for and what leaving early
costs. A member leaves by themselves in the app, and reads their last day and every payment first.
Nobody is held to anything they did not agree to when they joined.

## What a business can do

1. On a plan, say how much notice a member gives: days, weeks, months, or so many more payments.
2. Say what leaving inside a contract takes: only staff can end it, a set amount (each price may have
   its own), a share of what is left, or nothing. It never costs more than what is left to pay.
3. List the reasons that make leaving free. The member sends a photo as proof, and staff say yes or no.
4. Say what each price does when its contract ends: carries on, moves to another price, or stops.
5. Say how many days before a contract ends the member is told.
6. Let people start on a later day than the day they join.
7. Tick the joining fees it keeps when somebody leaves in the cooling-off days.
8. Do all of it for a member: end their plan on a chosen day, leave the fee out, and write why.

Notice, contracts and leaving fees are switched off until a person turns them on. The setting says to
check with a lawyer first.

## What a member sees

1. Before they join: the contract, the notice and what leaving early costs.
2. After: an email with a copy of the terms, and the terms on their membership's page.
3. **Cancel membership:** the last day, each payment still to come, the leaving fee, the reasons that
   make it free, and the bookings that would be cancelled. Then one button.
4. After: the last day, and **Keep my membership** until that day.
5. 30 days before a contract ends: what happens next, the price, and how to change it.

## Rules, all the host's

- The terms are the ones agreed when they joined. A change to the plan touches nobody on it.
- The last day is counted from the day they say so, and is never before what they have paid for ends.
- The last payment covers only the days used.
- Cancelling is always there, and no setting takes it away. When only staff can end a contract, the app
  sends a request, and the plan carries on until they answer.
- Somebody whose plan is paused can cancel: the pause ends and the notice starts.
- The payment provider still runs the schedule. The host asks for one last day.
- What a person confirmed is what is charged. If the figures changed after the screen opened, the
  confirm is refused and they are shown the new ones.

## Starting values

| Setting | A new plan | A plan already on sale |
| --- | --- | --- |
| When a contract ends | carries on | as it was |
| Told before | 30 days | 30 days, for people who join from now on |
| Notice | 14 days | none |
| Leaving early | none: the business chooses before the plan goes on sale | nothing asked |
| Reasons to leave free | medical, moving away, hardship, death | the same, unused |
| Cooling off | off | off |
| Can start up to | 30 days after joining | 30 days after joining |

## Acceptance criteria

Each is a test.

1. Five months into 12, with two more payments and $200: the screen shows both payments, the fee and
   the last day, and exactly that is charged.
2. A member who gives notice the day before a payment is told that payment will be taken.
3. Editing the plan afterwards changes nothing for people on it.
4. A $59 contract that moves to $65 charges $65 from the first payment after it ends, having told them
   30 days before.
5. Nothing is charged after the last day, over three periods of the test provider.

## Not here

Pausing by the member (stage 162), passing a plan to somebody else, renewing by itself with a new
contract, and money back for part of an upfront term.

A lawyer has not looked at notice, contract lengths or leaving fees. They are built and off.

## Not tested

Nothing here has run against a real Stripe account. No business turns it on until part 11 of the subscriptions
runbook ([`docs/subscriptions-stripe-runbook.md`](../subscriptions-stripe-runbook.md)) has been run in test mode.

## Status

- **Step 1** — built — PR #1346 — Contracts, notice and leaving
  (issue #211). Migration 2410, ADRs 2210 to 2215.

What the build settled or left:

- **In the phone app, Cancel opens the same screen as the website.** Leaving is not a purchase, so the
  rule that keeps buying out of the app does not cover it (ADR 2212).
- **Waiting for the contract to end** is offered beside leaving now, whenever leaving now costs
  something.
- **Bookings after the last day** that the plan pays for are cancelled when they confirm, not on the day.
- **Deleting an account** does not end a plan with notice or a contract. The person cancels it first.
- **A leaving fee** goes on the last payment. When there is no payment left it is an order to pay.
- A person who asked to leave for a free reason is counted from the day they asked, not the day staff
  answered.
- **When the payment provider refuses an end, waits for approval or gives no clear answer**, the last day
  is kept and asked for again each hour. The member's page and staff's page say it isn't confirmed. An
  account can't be deleted until it is.
- **A plan still waiting on health answers** has paid nothing, so leaving it is free and at once.
- **A leaving fee for a child's plan** is owed by the parent who pays for it.
- Draft pull request 1021 built notice as one setting in weeks. This replaces it.
