# ADR 2346: A stand-in, and a free no

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADRs [0763](0763-the-customers-check-on-a-free-time.md) and
[2144](2144-a-stand-in-is-shown-and-telling-people-is-a-setting.md).

## Context

A coach is away and has people booked. Rostering finds cover for classes. A one to one is chosen for who
gives it, so the client has a say.

## Decision

1. **Approved time off lists the one to ones inside it** as needing a stand-in, on Today and on Cover a coach.
2. **Only somebody free then who gives that service is offered**, by `staffing.free` with the booking itself
   left out. It is asked again as each is handed over, so a choice that has gone stale is refused.
3. **The time, the price and what paid stay.** A dearer stand-in costs the client no more.
4. **The client is told once and may say no for free at any time**, late limit or not, and gets the session
   back. So may one who is told nobody can take it. Handed back to the coach they booked, it is an
   ordinary one again and the late limit counts.
5. **Each stand-in gets one notice** with all of theirs.

## Consequences

- Classes keep Rostering's cover, though one drawing lists both together. Two ways to cover a class would
  disagree about who is teaching.
- No migration.
