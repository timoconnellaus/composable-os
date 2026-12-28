# ADR 2333: Places a class keeps back

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Extends [ADR 0431](0431-the-capacity-declaration-and-the-counter.md) (the counter).

## Context

Two rules make a class take fewer people than its places. With so many for each coach, a class for
12 takes 4 while one coach is on it. Some gyms keep a few places that only staff give out. A crèche
looks after four children under three for each adult, and ten who are older.

## Decision

1. **`capacity.keeps` works out what is kept back, and the host holds it on the counter** as it
   holds a place being paid for. Every count of what is left, on every screen and in every rule,
   already leaves held places out, so nothing else learns a new number.
2. **Places for each coach** (`each`) are the number times the people giving the class: its own
   coach and each other one on it. Never more than the class's own places. A class with no coach yet
   takes nobody: right for a crèche, and a surprise to a gym that names coaches late, so the setting
   and the class's card both say it.
3. **Nobody loses a place.** When a coach goes off sick, the class shows "2 over", nobody is removed,
   and nobody new gets in until there is room.
4. **Younger children have a number of their own** (`young`). Each child uses a part of one adult, a
   quarter or a tenth, and the parts may not come to more than the adults there are. Age is on the
   day of the class. A child whose age is not known counts as young.
   The counter is read before the ages are, so a child booked at the same moment is never missed.
5. **Places for staff** (`staff`) are let go at a set time. A place staff gave somebody is one of
   them. Until then a member reads the class as full and can join its waitlist. The desk still has
   places to give.
6. **Settled as part of the write that changes it**, and by the minute cron for what changes by
   itself: the time staff's places are let go, and a changed setting. What comes free goes to
   whoever waits.
7. **A second coach is a record**, `bookings.classcoach`: a shift, so it shows on that coach's roster
   and clashes with their other work.

## Considered

- **Changing the class's places.** The number staff typed would be lost, and a coach coming back
  would not bring it back.

## Consequences

- No migration: the hold uses the counter that is there.
- An object may keep places back only when it has no pool and one object claims its places.
