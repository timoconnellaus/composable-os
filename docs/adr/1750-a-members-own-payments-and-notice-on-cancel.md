# ADR 1750: A member reads their own payments; notice on cancel is a product's setting

Status: proposed, 2026-12-22 (branch `cloud/member-payments`). Decision 1 is built on the branch.
Decisions 2 to 4 are working defaults taken to keep the work moving: none is built, and each is
the owner's to change (under "For the owner").

## Context

The member's membership screens are drawn (the gym file: My membership on the website and in the
app, Cancel membership, A payment failed) and wait in `apps/screens/waiting/memberships/`, because
they show facts the host did not give a member and rules the platform does not have (stage 96,
Questions, 3):

- a membership's past payments, and for a failing payment the amount, the next try and the day
  access stops;
- the card's brand and last four digits;
- four weeks' notice on cancel, where the platform ends a subscription at its period's end;
- a member pausing by themselves, where `subscription.pause` is staff's only.

The host already holds the payments: every paid period is an order (ADR 0486), and a failing
subscription has `failing_since`, from which access is counted (`PAST_DUE_GRACE_DAYS`).

## Decision

1. **`subscription.payments`** (built): a read for staff and for a signed-in customer, of one
   subscription, through the visibility seam (a customer's own only; another's is not found). It
   returns the paid periods newest first (the order, when the host recorded it paid, what was paid and
   what was refunded since) and, while the subscription is past due or unpaid, `failing`: since
   when, one period's price, and when what it gives stops. Nothing new is stored. The provider's
   next try and its count of tries stay the provider's and are not shown.
2. **Notice on cancel is a setting of the product, in whole weeks, 0 by default** (not built). With
   0 a subscription ends at its period's end, as today. With more, `subscription.cancel` by a
   customer asks the provider to end it on the day the notice runs out, and a read says that day,
   the payments until then and the last day to resume. The gym product sets 4.
   **The notice a member is held to is the one in force when they joined.** It is written on the
   subscription when it starts (as cooling-off days are on its checkout). A change to the setting
   applies only to subscriptions started after it, and a subscription with none written has no
   notice.
3. **A member does not pause by themselves** (not built, no change): pausing stays staff's. The
   drawn Pause button is left out when the screens are built.
4. **The card is not stored or shown** (no change): the card row is a "Change my card" button to
   the provider's page (`subscription.portal`).

## Consequences

- My membership and A payment failed can be wired to the host, less the next try's day.
- The cancel screens wait on decision 2's build. The check that refuses a second cancel while one
  is being made (PR 958) is kept as it is.
- A notice longer than a period means the provider charges inside the notice. The read in
  decision 2 must say how many payments remain, before the member confirms.

## For the owner

1. Notice as a setting (decision 2), or keep ending at the period's end and redraw the cancel
   screens?
2. May a member pause by themselves, as a setting a business turns on?
3. Store the card's brand and last four digits, or keep only the button?

## Amended 2026-12-25 (stage 160)
"A payment failed" is built ([ADR 2202](2202-what-happens-when-a-payment-fails.md)). The host keeps the
failed payment as owed, with the day of the next try and the provider's page to pay it on, so the member
sees the amount with **Pay now** and **Change card**. The business chooses a fee, when bookings go on
hold and when staff are told.

## Amended 2026-12-25 (stage 161)
Decision 2 is replaced by [ADR 2210](2210-what-leaving-takes-is-kept-on-the-subscription.md) and
[ADR 2212](2212-leaving-is-a-record-with-one-last-day.md). Notice is said on each plan, in days, weeks,
months or payments. A new plan starts at 14 days, and a plan already on sale stays at none. It is still
the notice in force when somebody joined that binds them. It is switched off until a person turns it on,
because no lawyer has looked at it.

## Amended 2026-12-27 (stage 162)
Question 2 is answered. A member may pause by themselves when the plan says so, which a new plan does and
a plan already on sale does not until the business changes it
([ADR 2221](2221-a-member-pauses-by-themselves-inside-the-rules.md)).
