# ADR 2303: Once each is by person

Status: accepted, 2026-12-25 (stage 170). Widens
[ADR 0692](0692-one-person-per-folded-address.md) and
[ADR 0512](0512-one-per-person-and-tools-only-a-person-may-call.md).

## Context

An intro is once each. A past member with a second email address could take it again.

## Decision

1. **Two records are the same person** for these rules when they share an email address (a `+tag` aside), a
   mobile number (unless both dates of birth are held and differ), or a name with a date of birth (`core_same_people`, a database function, so the check
   and the limit agree).
2. It is used wherever "once each", "new people" and "coming back" are asked: offers, intro passes, free
   trials and proof of having been here.
3. **A family is not one person** though they share a parent's mobile: a linked child is never counted
   as their parent, nor as a brother or sister.
4. The records are not merged, and nobody is told another record exists. The refusal says
   "This one is for new people" and shows what they can have.
5. Staff may go past it with a reason (ADR 2300). Merging two people keeps one use counted.
6. It only counts uses. A payment page left open is closed for its own person alone, never for someone
   who only counts as them. What a parent buys for a child is asked of, and counted for, the child.

## Consequences

- Two people who share a mobile, are not linked and have no dates of birth on file count as one. Staff
  can let the second one past.
- A child who turned 18 is still not their parent: point 3 reads every link there was. Who counts as a
  child for a family price reads only the links that are open (ADR 2230).
- "Once every 12 months" is not built: once each is for good.

## Note (2026-12-28): the same rule for guests (stage 181)

Who counts as the same person is in `customers/same-person.ts`, and a gym's limit on guests asks it too
([ADR 2411](2411-a-guest-is-known-again-by-what-they-give.md)).

## Amended 2026-12-27: once in so many months, and the free class

"Once every 12 months" is built ([ADR 2471](2471-something-free-taken-by-its-holder.md)). The free first class is
counted by the same rule ([ADR 2470](2470-a-free-first-one-booked-by-the-host.md)).
