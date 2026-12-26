# ADR 2032: A member's own workouts

Status: accepted, 2026-12-25 (stage 143). Amends
[ADR 0447](0447-the-signed-in-scope.md) (the exercise bank),
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (a session is an assignment's or one
brought in) and [ADR 0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) (what a coach reads).

## Context

A session belonged to an assignment, so a member with no program had nothing to log a set on. The owner
wants a member to press Start a workout, pick exercises, tick sets and save, with no program and no
coach.

## Decision

1. **An own workout is a session** with `source: "own"`, its exercises as a `plan` of the same layout
   shape, and its sets rows of the log, also `own`. The history, the bests, the charts and the
   coach's client view read it as any other. `import` is not reused: only staff undo one of those.
2. **Private by ADR 2030**, with the member's own exercises. The bank's exercises have no owner
   and stay everyone's. A workout kept to do again (`programs.workout`) and the weekly goal
   (`programs.goal`) are the member's alone.
3. **The phone holds the whole workout and one call saves it** (`x.programs.ownSave`). It says what
   the workout is now; the host makes the session and its sets match. The phone makes the key, so a
   save sent twice makes one workout, and each save carries the phone's clock, so an older one
   arriving late is ignored. A tool for each press would have to reach the host in order; with no signal
   there would be a queue of dozens where now there is one.
4. **A set with no number yet** is written in the plan as "as many as they can" (`max`), the one kind
   of target that names no number.
5. **The weekly goal counts finished workouts, own or not:** a program's session on the day it was
   marked done, an own workout on its day, a class the member logged sets in. Weeks in a row are weeks
   the goal was met. The goal keeps every number it has had with the week it began, so picking a higher
   one never undoes a week already met.
6. **The gym's settings** turn off own workouts, and own exercises. What a member has stays readable
   and one under way can be finished.

## Considered

- **A tool for each press** (start, add an exercise, tick, finish), as the plan lists them. The
  presses are all there; they change the workout on the phone. See 3.
- **An object of its own for own workouts.** Every reader of sessions and sets would need a second
  read.
