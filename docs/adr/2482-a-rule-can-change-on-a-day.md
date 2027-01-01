# ADR 2482: A booking rule can change on a day

Status: accepted, 2026-12-26 (stage 188; [the spec](../stages/188-tell-members-about-a-change.md)).
Builds on ADRs [2130](2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md) and
[2480](2480-telling-people-about-a-change-is-a-purpose-of-its-own.md).

## Context

A business that tells people "from 1 March, cancel 12 hours before" had to remember to change the setting
that morning. Somebody who booked in February under the old rule was then held to the new one.

## Decision

1. **A notice can carry one rule and its new value** (`core_rule_change`). The host writes the setting
   when the day begins in the business's time zone.
2. **A booking keeps the rule that stood when it was made.** The host reads the setting as it was then,
   from the change's row, and asks nothing of the pack.
3. **Only a setting its pack marks as one people live by** (`says`, minutes or days) can change this way:
   how late a booking can be cancelled, how early it can be made. Anything else is changed in Settings.
4. A location with its own value for the setting is not touched.

## What was not chosen

- Copying every rule on to every booking. Each new rule would need a column, and old bookings would have
  none.

## Consequences

- A rule changed in Settings still applies at once, to every booking, as before.
- One change of the same rule at a time.
