# ADR 2182: A plan includes chosen rooms, counted apart from its classes

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 158 step 2). Amends ADR
[0493](0493-the-allowance-behaviour.md).

## Context

A membership holds so many uses a week and a class spends one (ADR 0493). Gyms include the sauna in
their top plan, some for as often as wanted, some twice a week. A sauna must not use up a class, and
a plan changed today must hold for everyone on it.

## Decision

1. **A holder may count some records on their own** (`spendsOn[].apart`: which number, and a week or a
   month). They take none of its other uses. Empty is as many as they like.
   What a list shows as used and left is of the other uses only (`rec_allowance`, migration 2381), and
   "Classes taken" on the dashboard leaves rooms out.
2. **What it covers may be read through a relation** (`when.in: "plan.rooms"`), at the moment of each booking.
   Changing which rooms a plan includes reaches everyone on it at once. What is booked stays booked.
3. **The plan says which rooms, and how many a week** (`memberships.plan.rooms`, `roomUses`). The number is
   one for all its rooms together.
4. **The Rooms screen asks Memberships** (`roomPlans`, `roomPlansSave`), so a room and its plans are set on
   one page. Only a person saves it. Where Memberships is not installed, the screen has no plans in it
   ([ADR 1385](1385-a-screen-reads-other-packs.md), amended).

## Considered

- **A second membership for rooms.** Rejected: a person would hold two, and a pause or an end would have to
  be done twice.
- **Copying the rooms to each membership when it starts.** Rejected: a room added to Unlimited would reach
  nobody already on it.

## Consequences

- A person may hold two plans that include a room. The one with a booking left pays, as for a class.
- A pass does not include a room yet. Someone with only a pass pays the room's price.
