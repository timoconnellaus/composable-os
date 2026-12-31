# ADR 2221: A member pauses by themselves, inside the rules

Status: accepted, 2026-12-27 (stage 162; [the spec](../stages/162-members-pause-themselves.md)).
Amends ADRs [0531](0531-staff-pause-a-membership-for-a-set-time.md) and
[1750](1750-a-members-own-payments-and-notice-on-cancel.md). Uses
[2041](2041-ages-checked-wherever-someone-books-or-buys.md)'s way of letting somebody past a rule.

## Context

Only staff could pause. Of the gyms looked at, 30 say how a pause is asked for and 22 charge for it.
Two things must stay true: the payment provider runs the pause (ADR 0531), and one place asks it to.

## Decision

1. **`subscription.pause` and `subscription.unpause` are open to customers**, for their own
   subscription, and `subscription.pauseUntil` moves the end of a pause that is running. A member says
   the day it starts and how many weeks or months. Only staff may give an exact moment, a special
   reason, or go past a rule.
2. **`subscription.pausing` answers what a pause comes to**, before anybody asks: whether they can, the
   rule that stops them and the day it lifts, the lengths and days allowed, the fee, the day they are
   back, the next payment, what is left of the limit, the contract's new end and the bookings that would
   go. The member and staff read the same answer.
3. **What was shown is confirmed.** The app sends the day back, the fee and the next payment it showed.
   If they are no longer right, the call is refused with `figures_changed` and nothing happens.
4. **Every rule is judged in one function** (`rulesBroken`), for a member, staff and a pack's tool alike.
   Each refusal has a code of its own (`pause_length`, `pause_notice`, `pause_limit`, `pause_times`,
   `pause_first`, `pause_day`, `pause_owes`, `pause_staff`, `pause_special`), and says the
   day it stops applying when there is one. That day is found by asking the same function about later
   days, so the two can't disagree.
5. **A person on the staff may go past any of them**, naming the rules they were shown, with a reason.
   What was passed is kept on the pause. What the provider refuses, nobody goes past.
6. **The yearly limit counts the days really paused.** A pause over 31 December counts in each year for
   its own days. "Any 12 months" is the 12 months up to the last day of the pause asked for. A pause
   ended early counts only until then. Special reasons and the time a business suspends somebody are not
   counted.
7. **A pause starts at the beginning of a day in the business's time zone**, or at once when it is today,
   and ends at the beginning of the day they are back. One that starts on a payment day starts at that
   payment's moment, and the provider pauses before it charges.
8. **Bookings inside the pause that the plan pays for are cancelled once the payment provider has it**, or
   has its new end: at once, or when its event shows that a pause which waited for approval has started.
   Refused, or never approved, the member keeps them. The plan pays for none on those days from the moment
   it is asked for. That is asked where a plan's uses are spent, so it holds for a pause that has
   not started yet.
9. **`subscriptions/changes.ts` stays the only owner of the provider's pause schedule.** A business that
   suspends somebody (stage 180) uses the same functions.

10. **Members pause in the phone app too.** A pause buys nothing: it takes no card and opens no payment
    page, so the rule about buying in the app (ADRs [0490](0490-the-course-plan-self-service-and-the-staff-side.md)
    and [0905](0905-the-purchase-scan-over-a-clients-own-app-code.md)) doesn't cover it. Paying what is owed
    first still happens where the app sends every payment.

## Consequences

- Coming back early charges a new period that day, less what was paid for and not used. The screen says
  how much first.
- The drawing shows the next payment a few days after the day they are back. The provider starts a new
  period on the day itself, so the screen says that day and the amount less what was already paid.

**Amended 2026-12-27**, when this met suspensions (stage 180, ADR 2400):

- **A suspended member can't start a pause of their own**, move one or come back from one: the rule
  `suspended`. They are told their payments are stopped, and staff see that the pause is a suspension's.
  Somebody leaving on a set day can't pause either.
- **A suspension over a pause of their own keeps both ends.** The provider holds the later one. The fee,
  the yearly limit and the contract's new end are worked out from the member's own end, so nobody pays
  for, or uses up, the time the business stopped them.
- **A suspension's pause is never counted, charged for, or added to a contract**, and it is not what
  cancels bookings: the suspension does that itself (ADR 2401).
- Bookings cancelled in a pause give back the place kept for an adult who comes with a child (ADR 2271).
