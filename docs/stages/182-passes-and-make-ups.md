# Stage 182: Passes and make-up classes

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Pass, Allowance, Make-up),
stages [32](32-memberships.md) and [153](153-when-and-how-much-people-book.md), ADRs
[0493](../adr/0493-the-allowance-behaviour.md),
[0494](../adr/0494-which-holder-pays-and-what-happens-to-uses.md),
[0511](../adr/0511-the-memberships-pack-and-passes.md) and
[2122](../adr/2122-what-pays-is-told-before-booking.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 42 of the gym app plan. Numbers: migrations 2620 to 2629,
ADRs 2420 to 2429.

- **All steps** — built — PR #1364 — When a pass's days start, days in a row, rooms on a pass, make-up classes, what pays for a class, and the messages before a pass or a make-up ends; migration 2620, ADRs 2420-2424

Different from the plan: the make-up rules are set once in Class settings, with a switch on each plan and
pass type, where the drawing had them on every pass; the class goes back on a pass that lasts longer than the
make-up would; a plan can't start straight after a pass (a subscription has no later first day), so a pass
suggests one instead; paying for a guest is piece 41's. A weekly booking never spends a make-up by itself, and
leaving a plan takes none away (ADR 2422). The make-up screens had no drawing. Not yet tried on
a real phone.

## Goal

A pass can start the day someone first comes, run for days in a row, and pay for exactly what the gym says.
Someone who says in time that they can't come gets a make-up class.

## What it is

1. **When its days start:** when it's bought, at the first booking, at the first visit, or the day staff start
   it. Until then the member reads that they haven't started and what starts them. It can have a last day to start.
2. **It ends at midnight** in the gym's zone on its last day. Staff can move the days, with a reason.
3. **Day passes:** 1 to 30 days in a row. The buyer picks the first day, up to so far ahead. No pausing and no
   cancelling, said before paying.
4. **Another pass straight after,** given by staff.
5. **What it works on:** class types, one to ones, rooms and times of day. A refusal says which pass covers it.
6. **Several at once:** the one that ends first is used first. The member can choose another.
7. **Two uses of one allowance:** each thing takes so many from the same count.
8. **Make-ups,** for the class types the gym picks: say so long before, so many at once or in a month or a
   term, use by the end of next month, the end of term or after so many days. On the same level, for the same person.
9. **Staff add or take off a make-up,** with a reason.
10. **A pass about to run out** is told at 14 and 3 days, with a way to book.
11. **When it ends,** a plan is suggested once (stage 170).
12. **Casual visits** can cost members and others different amounts, and a day pass covers classes, rooms or both.

## Settings

| Setting | Starts as |
| --- | --- |
| The days start | When it's bought |
| Must start within | 6 months |
| Pick the first day | Off |
| Make-ups | Off |
| Say so at least | 4 hours before |
| At most | 2 |
| Use by | The end of next month |
| When it ends, suggest | None |

A gym already running keeps what it has until it changes a setting.

## Not here

Visits that carry over, two counts in one pass, minutes, packs that buy themselves again, passing one to a
friend.

## Acceptance criteria

1. A pass started at the first visit counts 30 days from that day, at any time of day, across a clock change.
2. "Can't come" 3 hours before gives none, 5 hours before gives one, and the class list frees the place either
   way.
3. A third make-up is refused when two is the most.
4. A pass for one class type never pays for another.
