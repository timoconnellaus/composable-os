# ADR 2400: A warning is a record, and the steps are the business's

Status: accepted, 2026-12-26 (stage 180; [the spec](../stages/180-warnings-suspensions-and-set-fees.md)).
Builds on ADRs [2060](2060-one-place-that-says-whether-a-person-may-book.md),
[2062](2062-the-emails-of-a-hold.md) and
[2201](2201-an-amount-waits-for-the-next-payment.md).

## Context

A gym warns people who break its rules, and stops them for longer each time. Holds already stop a
person booking and coming in, and an amount can already wait for a next payment. What was missing is
why, how often, and a way for the person to answer.

## Decision

1. **`core_warning` holds one thing staff did about one person**: written down, warned, suspended,
   ended, or a set fee. It points at the hold (`core_person_stop`, kind `suspended`), the pauses and
   the charge it made. It never stops anyone itself: every rule that does stays in the one question of
   ADR 2060.
2. **The steps are a setting**, a list the business orders. Which time this is, is worked out when it
   is asked: warnings, suspensions and endings inside the months set, not taken back. What was only
   written down and fees do not count. Past the last step, the last one repeats.
3. **The steps suggest; a person decides.** Nothing is given without someone pressing. Staff may pick
   something lighter or heavier than the step.
4. **A house rule is any record of an object that says `houseRules: true`** in its manifest, so the
   host names no pack. The rule's words are copied when it is given: a rule changed or deleted later
   changes no warning.
5. **What happened is private.** It, and the photo, are answered by `warning.list` to a person on the
   staff with `people:hold`, and to nobody else: not the person, an AI, MCP, pack code or the audit log.
   The member's own reads (`me.warnings`) leave out what was only written down.
6. **Everyone with `people:hold` may warn.** Suspending, ending a membership, taking a step back and
   letting someone back need an owner (the admin role), unless the business says managers may.
7. **A suspension is ended through its warning.** `person.hold.start` no longer makes one, and
   `person.hold.end` refuses one, because the payments it stopped must start again too.
8. **Payments stop by the provider's own pause** on the subscriptions the person holds, never on ones
   they only pay for: a suspended parent's child keeps training. The plan's shortest and longest pause
   are rules for a member's break and do not bind it. "Keep going" is refused unless the business
   turned it on, which its page says to ask a lawyer about first. A payment that can't be paused is
   said before the suspension starts and after it.
9. **A set fee is a waiting charge** (ADR 2201) with its own warning record, so the person can answer it
   and it can be taken back. The email goes out in the save that adds it.

## Consequences

- A merged Person keeps both sets of warnings; erasing someone deletes theirs, a ban included.
- Suspending in one location only is left until a class knows its location (stage 168).
