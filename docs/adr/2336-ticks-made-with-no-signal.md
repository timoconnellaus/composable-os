# ADR 2336: Ticks made with no signal

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Builds on [ADR 0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md) (attendance).

## Context

A coach ticks people in from a phone, in a room with thick walls. The list has to work, and what it
sends later must not undo what the desk did meanwhile.

## Decision

1. **A tick is kept on the phone and sent when there is signal**: the booking's id, came or not, and
   when it was pressed. No name, no health note and no photo is kept. After a day it is dropped.
   It is kept under the account that made it, and another person signed in on the same phone or desk
   computer never sends it as theirs.
2. **A tick carries its own time** (`markedAt`), at most a day old and never ahead of now. A visit is
   counted when the person came, not when the phone found signal.
3. **An untick names the tick it takes back.** If somebody has ticked the person again since, it
   changes nothing.
4. **The same tick twice is one tick.** The host answers `already`.
5. **The list says how many ticks wait**, and which failed and why.

## Consequences

- The list has to have been opened while there was signal. A class never opened there has nothing to
  show.
