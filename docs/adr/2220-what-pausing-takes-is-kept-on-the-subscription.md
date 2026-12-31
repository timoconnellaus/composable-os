# ADR 2220: What pausing takes is said on the plan and kept on the subscription

Status: accepted, 2026-12-27 (stage 162; [the spec](../stages/162-members-pause-themselves.md)).
Builds on ADRs [2110](2110-a-plans-prices-are-records.md),
[2111](2111-what-a-member-agreed-is-kept-on-their-subscription.md) and
[2210](2210-what-leaving-takes-is-kept-on-the-subscription.md). Amends
[0531](0531-staff-pause-a-membership-for-a-set-time.md).

## Context

A plan had two numbers for pausing: the shortest and the longest, in days, read when staff paused
somebody. Gyms also set who may start a pause, how much of a year it may take, notice, a fee, the first
weeks it isn't allowed in, and whether it is added to a contract.

## Decision

1. **A plan object declares where it says these things**: `sellable.recurring.pausing` names the plan's
   fields. A price may name a longest pause and yearly limit of its own, or allow none.
2. **They are kept on the subscription when it starts** (`pause_terms`), as notice and leaving are.
   Lengths are whole weeks or whole months, one unit for the whole of a plan's rules.
3. **A plan that says nothing about who may pause keeps what it had**: staff only, within its shortest
   and longest in days, free, and not added to a contract. So a running business sees no change.
4. **Somebody who joined with no pausing rules follows the plan's rules as they are now.** Nobody agreed
   to anything about pausing then, a pause is always the member's choice, and they read what it costs
   before they confirm. Holding them to nothing would mean they could never pause by themselves.
5. **One function reads the rules** (`pauseTermsOf`), for the screen, the refusal and the fee.

## Consequences

- A business that changes the fee changes it for people who join later, and for people who joined before
  the plan had any rules.
- A plan paid once upfront has no payments to stop, so it can't be paused. Its member is told so.
