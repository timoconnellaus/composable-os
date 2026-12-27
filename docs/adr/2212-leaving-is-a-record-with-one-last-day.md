# ADR 2212: Leaving is a record with one last day, worked out before the person confirms

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Builds on ADRs [0485](0485-recurring-billing-the-provider-runs-the-schedule.md) and
[2201](2201-an-amount-waits-for-the-next-payment.md). Amends
[1750](1750-a-members-own-payments-and-notice-on-cancel.md).

## Context

`subscription.cancel` ended a subscription when its period did. Notice can run past that, through
several payments, and end inside a period. The person has to read all of it first, and be charged
exactly that. The provider runs the schedule and the host charges no card (ADR 0485).

## Decision

1. **`subscription.leaving` answers what leaving comes to**: the last day, each payment until then with
   its date and amount, the fee, the reasons that make it free and the bookings that would go. Staff and
   the member read the same answer, except why they leave, the reason that makes it free, its proof and
   staff's answer: those are for the member and staff with `subscriptions:manage`, and the audit log
   leaves them out.
2. **The last day is the later of the end of the notice and the end of what is paid.** Notice counts
   from the day given, to the end of a day in the business's time zone. When that day is also a payment
   day, the payment's own moment is the end, so nobody pays for the hours between them. Notice in payments
   counts every payment made since the day given, so an answer that comes late never adds one.
3. **The host asks the provider once, for that moment** (`cancel_at`). The provider takes every payment
   until then and the last one for the days used. The host works out the same amounts to show them.
4. **`core_subscription_leaving` is written before the provider is asked.** One row can be open for a
   subscription. An ask that was lost or refused is made again by the sweep each hour, and staff are told
   when it was refused. A plan with no notice and no contract has no day to keep, so there a refusal
   changes nothing, as ADR 0713 has it.
5. **What was shown is confirmed.** The app sends the last day and the total it showed. If they are no
   longer right, the cancel is refused with `figures_changed` and nothing happens. A paused plan starts
   again as they confirm, so its last part-payment shrinks while they read: an hour's worth of
   difference is allowed there.
6. **The leaving fee waits for the last payment** (ADR 2201). It is added when the next payment is the
   last one, so staying before then costs nothing. With no payment left it is an order to pay. Somebody
   who ends another way first (their payments fail, they use the cooling off, staff end it now) owes no
   leaving fee, and one already waiting is taken off.
7. **A free reason, or a contract only staff end, is a request.** A member adds a photo as proof, kept as
   a private file that only they and staff with `subscriptions:manage` open. The plan carries on until staff answer. A yes
   counts the notice from the day they asked and charges no fee. If the member takes the request back at
   the same moment, one of the two fails and changes nothing. The provider is asked for an end only
   while the record still says so.
8. **A paused subscription** ends its pause and the notice starts. The screen shows the payment taken
   then. The host asks for the end once it runs again.
9. **Bookings after the last day** that this subscription pays for are cancelled when they confirm.
10. **Staying** clears the day at the provider. When the last, shorter period has begun, the rest of it
    is charged, and the screen says how much first.
11. **Cancelling is allowed in the phone app's own screens.** The rule against buying there is about
    purchases. An app must let people cancel what it shows them.

## Consequences

- The order a shortened last payment makes is flagged as different only when it is not what the host
  worked out, to within one cent.
- Deleting an account doesn't get round notice or a contract: `me.deleteAccount` leaves such a plan and
  says to cancel it first.
- A plan with no notice and no contract cancels exactly as before.

**Amended 2026-12-27**, when this met ADR 0713's rules on the provider's answers:

- `subscription.cancel`, `subscription.leaving` and `subscription.leavingAnswer` answer `asked`: `sent`,
  `pending` (waiting for approval), `unknown`, `refused`, or null when nothing was asked yet. The member's
  page, the Subscriptions page and the answer to a request say so, and nobody is told their plan ends
  before the provider has it.
- Deleting an account is refused with `leaving_unconfirmed` while the provider doesn't have the end of a
  plan the person pays for and is leaving.
- A plan that waits for health answers (ADR 2373) has taken no payment. Leaving it is free and at once,
  whatever its terms, and it is never started afterwards.

**Amended 2026-12-27** (stage 162): someone who is paused can still leave. The pause ends, and the fee for the
days it ran is owed ([ADR 2222](2222-a-pauses-fee.md)).

## Not done

Money back for part of an upfront plan. Leaving part of a family plan.

**Amended 2026-12-27** (ADR 2400): while a suspension keeps the payments stopped, leaving ends the plan at
once with no notice, and a later day is refused.
