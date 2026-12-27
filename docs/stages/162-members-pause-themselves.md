# Stage 162: Members pause themselves

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0485](../adr/0485-recurring-billing-the-provider-runs-the-schedule.md),
[0531](../adr/0531-staff-pause-a-membership-for-a-set-time.md),
[1750](../adr/1750-a-members-own-payments-and-notice-on-cancel.md),
[2201](../adr/2201-an-amount-waits-for-the-next-payment.md),
[2210](../adr/2210-what-leaving-takes-is-kept-on-the-subscription.md),
[2212](../adr/2212-leaving-is-a-record-with-one-last-day.md), the skills `product-gym` and
`write-extension`; code: `packages/core/src/subscriptions/`, `packages/gatekeeper-payments/`,
`packs/memberships/`.

Status: **spec agreed (owner, 2026-12-25)**. The owner agreed the gym app's pieces and their drawings;
this is piece 22. The agreed screens are in `.kim/mockups/gym/plan-prices/`: the member's Pause, and
"+ Pausing" on a plan. Not drawn: coming back early, making it longer, asking for a special reason,
staff's list of people who asked, and the business's list of special reasons.

## Goal

A member pauses their own membership inside the business's limits, and reads the fee, the day they are
back and the next payment first. Staff keep the last word.

## What a business can do

1. On a plan, say who starts a pause: members themselves, members ask staff, or only for a special
   reason.
2. Say the shortest and longest pause in whole weeks or months, the steps between them, and the most in
   a calendar year or in any 12 months, as a length, a number of pauses, or both.
3. Ask for days of notice, start and end pauses only on payment days, and allow none in the first weeks
   or months, or during a contract.
4. Charge nothing, one fee, an amount for each week or month, or a share of the price.
5. Say whether a pause is added to the end of a contract.
6. Give one price of a plan its own longest pause and yearly limit, or no pausing at all.
7. Keep a list of special reasons: a name, the longest or no set end, free or not, and whether proof is
   needed. These are outside the yearly limit.
8. Do any of it for a member, past any rule, with a reason.

## What a member sees

1. **Pause membership:** the day it starts, how long (a stepper with only the lengths allowed), then the
   fee, the day they are back, the next payment, what is left this year, the contract's new end and the
   bookings that would be cancelled. Then one button.
2. While it is paused: **Paused until** the day, **Come back early** and **Make it longer**, each with
   what it costs first.
3. When a rule stops them: the rule, and the day it stops applying.
4. When they owe money: the amount, and a button to pay it.
5. For a special reason: they choose it, add a photo when proof is needed, and staff answer.

## Rules, all the host's

- The rules are the ones on the plan when they joined. Somebody who joined before their plan had any
  follows the plan's rules as they are now.
- A pause starts today or later, never earlier.
- Part weeks count as whole weeks for the fee and the yearly limit counts the days really paused.
- Coming back early ends the pause that day. The payment provider starts a new period then, less what was
  already paid for and unused.
- The fee goes on the payment that starts them again. In a pause longer than one payment it is taken at
  each usual payment date instead, on the card they pay with.
- What a person confirmed is what is charged. If the figures changed after the screen opened, the
  confirm is refused and they are shown the new ones.
- Bookings inside the pause that the plan pays for are cancelled once the payment provider has it, and none can be made for those days.
- The payment provider still runs the schedule, and `subscriptions/changes.ts` is the only thing that
  asks it to pause.

## Starting values

| Setting | A new plan | A plan already on sale |
| --- | --- | --- |
| Who starts a pause | members | staff only, as it was |
| Shortest and longest | 1 week, 8 weeks | as it was, in days |
| The most | 8 weeks a calendar year | no limit |
| Notice, fee, first weeks | none | none |
| Starts and ends on | any day | any day |
| Added to the contract | yes | no |
| Special reasons | Illness or injury: 3 months, free, with proof | none until the business adds one |

## Acceptance criteria

Each is a test.

1. 10 days at $2.50 a week shows and charges $5.00.
2. A third pause in 12 months is refused when the limit is two, by any route.
3. A 3 week pause moves the contract's end by exactly 3 weeks.
4. Coming back early charges from that day, once, with the new next payment shown first.
5. The yearly count starts again on 1 January, or rolls, as set.

## Not here

A pause that turns into leaving, free for the first weeks and paid after, and seasonal offers.

## Not tested

Nothing here has run against a real Stripe account. Part 12 of the subscriptions runbook
([`docs/subscriptions-stripe-runbook.md`](../subscriptions-stripe-runbook.md)) says what to run in test
mode before a business charges for a pause.

## Status

- **Step 1** — built — PR #1421 — Members pause themselves (issue #210). Migration 2420, ADRs 2220 to 2224.
  The member's screens on the website and in the phone app, "+ Pausing" on a plan, the list of people who
  asked, and staff's own pause on a subscription's page. Two things differ from the drawing: the next
  payment is on the day they are back (ADR 2221), and when a payment comes before the pause starts,
  the line reads "Payment when you're back". Left: a Stripe test-mode run (runbook part 12), and the
  phone screens on a real phone.
