# ADR 2284: Opening a location

Status: accepted, 2026-12-25 (stage 168). Builds on ADRs
[2280](2280-a-value-of-its-own-at-a-location.md) and [2281](2281-where-a-plan-works.md). Amends ADR
[0910](0910-locations-a-base-record-inside-the-one-organisation.md).

## Context

A second location starts as the first with a few changes. A copy that takes too much brings the
first one's people or money with it. And a plan "for every location" now has one more, which
somebody has to decide.

## Decision

1. **`location.create` takes `copyFrom`.** It copies the records an object declares as part of how a
   location is set up (`located: { copied: true }`, only Bookings' rooms), the week's opening and
   staffed hours, and what already differs there (ADR 2280). Class types, plans and rules are the
   organisation's and need no copy.
2. **`copied` is refused on anything that holds a person, a payment, a place or a state** by the
   manifest check, so a pack cannot copy a booking by mistake.
3. **Every plan and pass that works everywhere, or at chosen locations, is answered yes or no**, if
   it is on sale or somebody has it. `location.plans` lists them; a missing answer refuses the
   location (`location_plans`). One that works at a member's home needs none.
4. **The answer holds for what people already have.** No turns "every location" into the ones there
   were, on the plan and on each membership made from it. Yes adds the new one to a chosen list.
5. **An order keeps where it belongs** (`core_order.location`): where what was bought is held, else
   the buyer's home. An order from before reads as the main location's.

## Consequences

- One request opens a location, or nothing is changed.
- Classes are not copied: a timetable at a new place has other coaches and times.
- At most 200 rooms are copied.
