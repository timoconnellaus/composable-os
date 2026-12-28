# ADR 2475: Messages for the first weeks

Status: accepted, 2026-12-27 ([stage 187](../stages/187-free-class-and-first-weeks.md)). Amends
[ADR 1370](1370-pipelines-follow-ups-and-campaigns.md), point 6 (how long a follow-up may wait).

## Context

A follow-up on a step waited a week at most. A new member's first month needs messages at 1, 7 and 30 days,
which stop when they no longer fit.

## Decision

1. **A follow-up may wait up to 90 days.** The choices after a week are 2 and 3 weeks, and 30, 45, 60 and 90
   days.
2. **The first weeks are a pipeline**, one the gym product offers to start from. A membership starting puts the
   person on it, and one ending takes them off, which stops what is left. No second engine sends messages.
3. **Nothing is sent until a gym makes it and reads it.** The three texts are about the person's own membership,
   so they need no yes to offers. "Ready to join?", a week after a first class, is an offer: it needs the yes,
   and joining before then stops it.
4. **Who hasn't come in** is not built here. Bookings' "has stopped coming" (stage 173) lists anyone with a
   plan and no visit for so many days, counted from the day the plan began: 10 in a new gym, off in one
   already running. A second list for new members would say the same people twice.

## Consequences

- A person may be on two boards at once: joined on one, in their first weeks on the other.
- The limits of ADR 1370 hold over both: three texts a week, quiet hours, and STOP.
