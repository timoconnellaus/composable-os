# ADR 1751: Notice on cancel is a pack's setting, kept from when a member joined

Status: proposed, 2026-12-22 (branch `cloud/membership-notice`, a draft pull request that is not
to be merged until the owner has seen the rule). It builds decision 2 of
[ADR 1750](1750-a-members-own-payments-and-notice-on-cancel.md) (proposed), which is a working default and not yet the owner's decision. The
host's half is built; "Not built" says what is missing before any product may use it.

## Context

The gym's designs give four weeks' notice on cancel (Cancel membership: notice starts, last day,
payments until then). The platform ends a subscription at its period's end (ADR 0485). The gym is
one product: another business has no notice, or two weeks. A notice also changes how long a person
goes on paying, so the terms a member agreed to when they joined must not move under them.

Cooling off (ADR 0647) already has this shape: a pack names a number setting of its own, a person
changes it, and the days in force are kept on the subscription's checkout when it starts.

## Decision

1. **A plan's pack names the setting**: `sellable.recurring.notice: { setting }`, a number setting
   of the pack in whole weeks, bounded from 0 to at most 26 (`MAX_NOTICE_WEEKS`), a person's to
   change (`personApproves`), and 0 or no default: no notice until a person sets one. A pack that
   does not declare it has no notice. The SDK's manifest check refuses anything else.
2. **The weeks are kept when the member joins.** `subscription.start` reads the setting once and
   writes it on the checkout (`core_subscription_checkout.notice_weeks`, migration 1796). That
   number is the only one ever read for that subscription. A change to the setting, longer or
   shorter, reaches only subscriptions started after it. A subscription with nothing kept (its
   plan declares none, or it started before the column) has no notice.
3. **The end is counted from the day of cancelling and never cuts paid time.** A cancel made now
   ends the subscription at the later of now plus the kept weeks and the end of the period already
   paid for (`subscriptions/notice.ts`, `noticeEnd`). The payments until then are the renewals
   that fall before that day.
4. **`subscription.cancelTerms`** (staff; a customer, their own through the seam) answers it
   before anyone cancels: the weeks, the day it would end, the payments until then and one
   period's price. A screen shows these and works nothing out.

## Not built

- **`subscription.cancel` does not yet ask the provider for the notice's day.** The payments
  gatekeeper's cancel takes `period_end` or `now`. It needs a third form (end on a day), in the
  fake provider and in Stripe's requests, with what the provider does to the last part period
  decided there (a part payment, or none). Until then a customer's cancel still ends at the
  period's end, which is never later than what `cancelTerms` says.
- **Changing your mind.** `subscription.resume` refuses an end date set at the provider. Under a
  notice the member must be able to undo it until the day.
- **No pack declares a notice.** The Memberships pack and the gym product are unchanged, so
  nothing a member sees or pays changes with this branch. Do not declare one before the two
  points above are built: the terms shown would not be the terms applied.
- Staff ending a membership (`now`, or the staff queue's End a membership) is not changed.

## Consequences

- A business can never lengthen the notice of people who have already joined. To change their
  terms it must make new agreements with them, outside this setting.
- A member on a long notice and a short period pays several more times; the cancel screen must
  show the count before they confirm (the design does).
- The day is counted in whole weeks from the moment of cancelling, in UTC. Whether it should run
  to the end of that local day, as cooling off does, is open.

## For the owner

1. Is a notice the right rule at all (ADR 1750, question 1)?
2. Should a notice ever be allowed to reach existing members, for example when a member agrees
   to new terms? This ADR says no.
3. The last part period inside a notice: charge a part payment, or stop charging at the last full
   period?
