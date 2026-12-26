# ADR 2402: The business ends a membership, and may say no to a new one

Status: accepted, 2026-12-26 (stage 180). Builds on
[ADR 0485](0485-recurring-billing-the-provider-runs-the-schedule.md).

## Context

The last step is that somebody has to leave. The business chooses the day, what it pays back, and
whether they may come back.

## Decision

1. **`warning.give` with `end`** puts them on hold from the day chosen, with no end, and cancels the
   bookings after it. Today: the subscriptions they hold are ended at the provider straight after the
   save. A later day: the hourly step ends them once it comes, trying again each hour and telling owners
   when the provider refuses.
2. **Money goes back through the refund that exists** (`order.refund`, which waits for a person to
   approve). The screen offers their last payment; the host never works out a share.
3. **"Can't join again"** is on the warning, not the person. While it stands, a plan or a pass is
   refused to them signed in, and to staff buying for them, who are told to let them back first. A
   visitor who typed the same address is not refused, because that would say something about whoever
   has it; owners are told instead (as ADR 2060 does for bookings).
4. **Taking it back** ends the hold and the ban. A membership already ended at the provider stays ended:
   the person joins again.
