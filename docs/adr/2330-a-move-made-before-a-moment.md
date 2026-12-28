# ADR 2330: A move the host makes before a moment

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Extends [ADR 0550](0550-timed-moves-and-a-cancel-that-races-a-booking.md) (timed moves).

## Context

The host made a record's move only after a moment: a no-show half an hour after a class ends. Two
things a gym asks for happen before one. A place nobody has checked in to goes to the next person
five minutes before the start, and a class with too few people is called off two hours before. Both
are told to people in advance, so they must happen at the time that was said or not at all.

## Decision

1. **`states.after` takes `minutesBefore`**: a class type's number, else the business's setting at
   the class's location. Empty, or 0, and the move is never made. A week is the most.
2. **`lateBy` is how late it may still be made** (15 minutes here). If the host was down past that,
   the record stays as it is. A class people have already been told is on is not called off at its
   start.
3. **Conditions are the declaration's**: `when` (a choice made in the settings), `unless` (a yes on
   the record), `ifFewer` (fewer than so many records point at it), `sinceBefore` (it was in its
   state before the moment). `sets` fills up to three text fields with words the pack wrote.
4. **The move is checked twice**: when the minute's work is read and again as it is made, from the
   state it was read in. Two ticks, or a tick and a person, make it once.
5. **`state.ahead` says what will happen**: for a list of records, when each is looked at, where it
   goes, how many it needs and has, and whether the host acts or a person must. Today, the class
   card and the reminder all read it, so nobody is told a time the host does not keep.

## Consequences

- No migration. When a record came into its state is in the history the host already writes.
- With the number set nowhere, a minute costs one read for each such rule. With it set, the classes
  that start within the longest of those times are worked out one at a time.
