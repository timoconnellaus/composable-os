# ADR 2332: A class with too few people

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Builds on [ADR 2330](2330-a-move-made-before-a-moment.md).

## Context

A coach should not travel for one person, and one person should not travel for a class that is then
called off at the door. Gyms differ on who decides.

## Decision

1. **Fewer than N booked at a set time before**: the business chooses the number, the time, and
   whether the class is cancelled by itself or staff are asked. A class type can differ.
2. **Cancelled by itself is the same cancel as staff's**: visits come back, a paid place is
   refunded, the timetable shows the class crossed out with "Too few people booked", and everyone
   booked is told. The number counted is people with a place, paying ones included. Those waiting
   are not counted.
3. **Asked is a question on Today and a notice in the app**: "Mobility has 1 booked. Call it off?"
   with "Keep it" and "Call it off and tell 1 person". The person who cancels a class today is the
   person who answers it. The question goes away when enough people book or the class starts.
4. **"Keep it" is kept on the class** (`keepOn`), so it is asked once and the host leaves it alone.
5. **Never later than was said.** Past its time by more than 15 minutes a class is not called off by
   itself. Within those minutes it goes only if there were too few at its time as well as now, so a
   cancel at five past never calls off a class that had enough when everyone was told.

## Considered

- **Asking the coach.** They may not be at work two hours before, and cancelling a class is not
  theirs to do.
