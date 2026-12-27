# ADR 2173: The door asks for the same needs

Status: accepted, 2026-12-25 (stage 157). Extends
[ADR 2291](2291-may-they-come-in-now.md).

## Context

ADR 2291 left "an induction as a reason" for later, because levels and skills were not on main. A gym
keeps a 12 year old off the floor until their induction is done, whatever plan they hold.

## Decision

1. **Each location's Getting in has "Needs"**, the same document as a class type's, with the same choices.
   Null, the start, asks for nothing.
2. **It is a reason of its own**, `needs`, said after the plan's reasons and before anything about nobody
   being on. The person reads what they need and where to get it. The tablet says "Please see the desk",
   as for every reason. Staff see "Something they need first" and may let them in with a reason.
3. **Somebody booked in now is not asked.** The thing they booked was asked what it needs, and the induction
   itself is often what they came for.
4. **It is kept in `core_settings`**, one row for each location that asks for something. The door's own table
   has no column for it, and this stage adds no migration.
5. **A level or skill a door asks for is held out of the Trash**, and the refusal names the location.

## Consequences

- A need for people under an age asks for a date of birth at the door from anybody who hasn't what is
  needed and has none held.
- Moving it to a column of `core_door` later is one migration and changes no answer.
