# ADR 2210: What leaving takes is said on the plan and kept on the subscription

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Builds on ADRs [2110](2110-a-plans-prices-are-records.md) and
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md). Replaces decision 2 of
[1750](1750-a-members-own-payments-and-notice-on-cancel.md).

## Context

Gyms ask for notice in days, weeks, months or payments, and take a set amount, a share of what is left
or nothing for leaving inside a contract. Whether they may do so depends on where they are, and no
lawyer has looked at it. A member must only ever be held to what they agreed to.

## Decision

1. **A plan object declares where it says these things**: `sellable.recurring.leaving` names the plan's
   fields for notice, leaving early and the reasons that make it free, and the business's settings for
   the switch, the days told before and the days a start may wait. A price may have its own amount.
2. **They are kept on the subscription when it starts** (`leave_terms`), from the payment page the
   person opened. A later change to the plan, the price or a setting touches nobody on it.
3. **One switch turns notice and leaving fees on.** It must be a setting a person approves, and it must
   start off: the reconciler refuses a manifest where it does not. While it is off, people who join keep
   no notice and no leaving fee. People who joined while it was on keep theirs.
4. **A leaving fee is never more than what is left to pay**, worked out by the host on the day.
5. **Cancelling can't be switched off.** "Only staff end it" makes the member's cancel a request.

## Consequences

- A business that is running sees no change until a person turns the switch on, and then only for people
  who join after that.
- A pack writes no code for this. It names fields.
- Migration 2410 only adds. The release before it reads none of it, so a rollback is safe. After one,
  somebody already leaving still leaves, because the provider holds the day.
