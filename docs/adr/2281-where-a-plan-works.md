# ADR 2281: Where a plan works

Status: accepted, 2026-12-25 (stage 168). Amends ADR [0493](0493-the-allowance-behaviour.md) with a
dated note and replaces stage 64's `covers`.

## Context

Stage 64 planned a list of covered locations on each plan and pass, empty for every one. Gyms sell
a third kind: a plan that works at the member's own club, whichever that is. As a list it would be a
plan for each club, and each would need changing when somebody moved.

## Decision

**An object declares `worksAt`: a choice of every location, their home location or chosen ones, and
a relation to the chosen ones.** Memberships declares it on a plan, a pass type, a membership and a
pass.

1. **The condition is the allowance's.** `spends.conditions` gains `worksAt: true` beside `in`,
   `atLeast` and `below`: the spender's field is a location, judged by the holder's own `worksAt`.
   It is asked wherever a use is spent, so there is no route around it.
2. **Home is read when a class is booked**, from the Person the plan belongs to. Someone who moves
   takes their plan with them, and a booking made before stays.
3. **The fields are copied when a plan or a pass is given** and changed only by the host after that,
   as ADR 0513 keeps everything a person was sold.
4. **Refused, it says what would cover it.** The reason is `not_at_location`: "Not in your plan. See
   All locations." names what is on sale and works there, and nothing hidden.
5. **A record a customer could write is refused by the manifest check** as either field.

## What was not chosen

- An empty list meaning every location: adding a location would then hand it to everybody, or take
  away a choice, without anyone saying so (ADR 2284).

## Consequences

- A plan made before this has neither field and works everywhere, as it did.
- A limit on how often a member goes to another location is not here.

## Note (2026-12-26): weekly bookings and rooms

A booking the host makes from a weekly one is a use like any other, so it is asked the same thing
each week (ADR 2260). A room is at a location, and its booking keeps a copy of which. A plan that
pays for rooms pays only for those where it works, and anyone else is told the room's price
([ADR 2182](2182-a-plan-counts-room-bookings-apart.md)). With two or more locations, setting up a
room asks which it is at.
