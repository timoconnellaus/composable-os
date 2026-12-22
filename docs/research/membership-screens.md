# The member's membership screens: what the host lacks

Checked 22 December 2026 against main at `4cb368d`. No code was changed. This note is the pick-up
for whoever builds the four screens that wait in `apps/screens/waiting/memberships/`.

## Result

None of the four can be built as drawn on today's host. Each shows facts the host does not hold or
does not show a member, and two of them show rules the platform does not have. Stage 96 says the
same (Questions, 3: "Default: they wait"), and its spec makes moving a waiting screen into its
pack the work of the stage that builds the operations. No such stage is specced.

Nothing else is building them: no open pull request or branch touches these files, and
`cloud/review-memberships` (PR 992) changes the staff dashboard only.

## Since this note (22 December, later)

- Step 1 below is built on branch `cloud/member-payments` (PR 1007): `subscription.payments`, a
  read for a payer and staff of one subscription's paid periods and a failing payment (since when,
  one period's price, when access stops). The provider's next try is still not held.
- Working defaults, taken to keep the work moving and written in ADR 1750 (proposed, on that
  branch). Each is the owner's to change:
  - Notice on cancel is a product's setting in whole weeks, 0 by default; the gym sets 4. The
    notice a member is held to is the one written on their subscription when they joined, so a
    change never reaches people who joined under other terms.
  - A member does not pause by themselves. The drawn Pause button is left out.
  - The card is not stored or shown. The row is a "Change my card" button.
- The generated views cannot be edited by hand (`design/tools/gen.mjs --check`), and FigCraft does
  not run in a cloud thread. So before the blocks are wired, the gym file needs My membership
  without Pause and without the card's details, and failed-payment words without a retry day.
- The pack's hook for the new read is kept as a patch, not merged: a change to
  `packs/memberships/client/` makes 26 docs pictures stale, so it goes in with the block change
  that redraws them.

## Screen by screen

| Screen (waiting file) | Drawn fact or action | The host today |
| --- | --- | --- |
| My membership, website and app (`my-membership-web`, `my-membership-app`) | Name, price and how often | Held: `subscription.list` gives `planTitle`, `amount`, `currency`, `interval` |
| | Next payment, day and amount | Held: `currentPeriodEnd` and `amount` |
| | What it covers | Held: `x.memberships.mine` (the block's `allowsWords`) |
| | Card ("Visa ending 4242") | Not held. The card is the payment provider's, changed on its page (`subscription.portal`); no operation returns a brand or last four digits |
| | Payments, each with a day, an amount and Paid or Failed | No operation lists a subscription's payments to a member. `order.list` is orders, not a subscription's charges |
| | Pause (a member pausing by themselves) | `subscription.pause` is staff only. The owner's choice |
| A payment failed (the member's alert, and staff's `failed-payment`) | The amount that failed, the day of the next try, the day access stops | A member sees `state: "past_due"` only. `failingSince` is staff only. The next try and the number of tries are the provider's and are not stored. The day access stops could be worked out from `PAST_DUE_GRACE_DAYS` (`subscriptions/sweep.ts`) but no operation says it |
| | Change my card | Held: `subscription.portal` |
| | Staff: text a link to change the card | No operation found for it; text messages are another builder's tonight |
| Cancel membership (`cancel-membership-web`, and in the app) | Notice starts, last day after 4 weeks, payments until then, what happens to bookings after, the last day to change your mind | `subscription.cancel` ends at the period's end with no notice. Nothing says how many payments remain or what happens to bookings. Changing your mind is `subscription.resume`, until the period ends. The owner's choice |

The existing blocks (`memberships-mine`, `memberships-native-mine`) also do things the drawn
screens do not show: a change of plan, cooling off with its refund, and a child's memberships.
Replacing their markup with the generated views must keep those, so the frames need those states
drawn first or the blocks keep both.

## What building them takes

In the order that unblocks the most:

1. **A member's payments and failed payment, from the host.** One read operation for the member
   (and staff), for one subscription: its charges (day, amount, paid or failed), and while a
   payment is failing the amount, the day the provider tries next and the day access stops. The
   provider's events already reach `subscriptions/events.ts`; this stores what a member is shown. Against the fake provider first. With it, My membership and A
   payment failed can be wired, less the card row.
2. **The card row.** Either the host stores the brand and last four digits the provider sends
   with a payment method (never the number), or the row becomes "Change my card" with no card
   named. A design choice.
3. **Notice on cancel**, if the owner wants it: a number of weeks in the product's configuration
   (0 for today's rule), which `subscription.cancel` turns into an end date at the provider, and a
   read that says the last day, the payments until then and the last day to resume. The cancel
   check that PR 958 added for two requests at once stays as it is. This is a significant decision:
   ADR 1750 is kept for it.
4. **A member pausing by themselves**, if the owner wants it: `subscription.pause` opened to the
   `customer` audience behind a product setting, inside the plan's shortest and longest pause. A
   reviewed change (ADR 0402).

Weekly billing is not a blocker: `interval` already takes `week`. The gym's plans are seeded
monthly (`packs/memberships/index.ts`), which is configuration.

## Questions for the owner

1. Notice on cancel: a setting a business can change (the gym's 4 weeks, others none), or keep
   ending at the period's end and redraw the cancel screens?
2. May a member pause by themselves, as a setting a business turns on?
3. The card row: store the brand and last four digits, or show no card and only the button?
