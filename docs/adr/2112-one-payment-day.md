# ADR 2112: One payment day for everybody, by holding the first charge

Status: accepted, 2026-12-25 (stage 151; [the spec](../stages/151-plan-prices.md)). Builds on ADRs
[0485](0485-recurring-billing-the-provider-runs-the-schedule.md),
[0489](0489-one-free-trial-per-person-per-plan.md) and
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Context

Many businesses take every payment on one day. A member who joins on another day pays for the days
until then, either by the day or as a full payment. Stripe's Checkout can set the billing day
(`billing_cycle_anchor`), but not together with a free trial, and it works out the part itself.

## Decision

1. **`sellable.recurring.payDay` names a setting of the pack and the plan's fields that take its
   place.** The payment day is the day each member joined, or shared. When shared, a price paid by the
   week has a weekday, and one paid by the month or year a date from 1 to 28.
2. **The first charge is held until the shared day** with the provider's `trial_end`, and the days
   until then are one line paid at once: by the day, or the full amount.
3. **It is counted at midday in the business's time zone** and is at least 49 hours ahead, because the
   provider refuses a hold under 48 hours. A shared day nearer than that is skipped for the next one,
   and the first part covers the days until then.
4. **Joining on the day itself pays in full**, with no part.
5. **A free trial runs on to the first shared day after it ends.** The free days grow and nothing is
   charged for part of a period.
6. **The host's own trial rules do not see a held first charge as a free trial.** It uses no trial of
   the person's.

## Consequences

- The provider calls these days a trial in its own dashboard and may send its trial reminder. The
  runbook says to turn that email off.
- Staff cannot pause a membership in these days: the provider refuses to pause one it calls on
  trial, so the host refuses first and gives the day it can be paused after.
- A plan can differ from the business's setting.

## Not done

Moving a payment that falls on a weekend or a public holiday. The provider does not offer it for a
subscription's own schedule.
