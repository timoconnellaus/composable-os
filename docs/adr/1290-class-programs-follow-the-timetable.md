# ADR 1290: Class programs follow the timetable

Status: accepted, 2026-12-13 (stage 93, decisions 40 to 45).

Amended 2026-12-22 by [ADR 1680](1680-sessions-run-in-turn-and-targets-as-written.md): a class program
may run its sessions in turn, one list dealt across the week's class slots, in place of each
weekly class running the same number every week.

Amends [ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (Programs' layout and
assignments). Records the owner's decisions 40 to 45 of stage 93, made in the interview of
2026-12-13 about the program builder.

## Context

A class program's sessions each carry a weekday (`day`, 1 to 7). Assigning the program to a class
type from a Monday dates every session: week w's session on day d is dated
start + 7(w−1) + (d−1). `classToday` answers a class type's sessions by that date.

That ties the program to the timetable, and the two don't match how a gym works:

- Bodyweight runs two or four times a week, and every class that week does the same session. A
  program written with weekdays has to repeat that session on each day, and a timetable change
  (Monday's class moves to Tuesday) leaves sessions on days with no class.
- Handstands runs three times a week with a different session each time (press, balance, press
  again). That is a fixed slot in the timetable, not a weekday of the program.
- A class's programming changes over time: one block of weeks, then the next.

## Decision

1. **A class program's week has sessions numbered 1, 2, 3, each with an optional name.** The
   session has no weekday. A program with one session a week is the common case. Blocks inside a
   session keep their letters (A, A1, A2), so "Handstands 1, A2" reads cleanly. Online and a
   person's own programs already number their sessions (ADR 1280), so every kind of program now
   works the same way.
2. **Each class in the timetable runs one session number.** The number is set on the timetable's
   weekly class (`bookings.series`), by a field Programs adds to it. A class type whose program
   has one session a week runs it at every class, and there is nothing to set. A class whose
   series names a number the week does not have runs no session, and the class type's programs
   page says which classes those are.
3. **A class type's programming is a queue of programs, each from a start week.** When one ends
   the next starts, and staff see what is coming. With nothing queued the classes run without a
   program, and the programs list says so. Two different programs on one class type in the same
   week are not supported (the owner, "leave that out for now").
4. **What a person reads:** "Handstands 1 · Press day" in the timetable and on the TV, the name
   leading where there is one. A class type with one session a week reads only its name,
   "Bodyweight".
5. **`classToday` answers a class by its series and date:** the week of the class type's current
   program that the date falls in, and the session numbered as the series says. It no longer
   reads dated session records for classes.
6. **Live programs with weekdays move across once.** Each week's sessions are numbered in weekday
   order (Tuesday 1, Thursday 2, Saturday 3), the class type's series are set to match, and a
   person checks the result before it is published.

## Consequences

- The builder loses its weekday pills for class programs. It picks a week on the program's
  phases, then a session by its number and name. A class type with one session a week shows no
  session pills at all. The rest of the builder's design is [ADR 1300](1300-the-class-program-builder.md).
- The layout's `day` stays in the schema for the move, read only for old versions, and is dropped
  from new saves. `programSave` refuses `day` on a class program once the move is done.
- `assign` for a class type adds the program to the class type's queue at a start week, rather
  than dating sessions. Logged sets keep naming the session they were done in (program, version,
  week and number), so a person's history is unchanged.
- Coverage (chart F) already weights a class program by its class type's classes in the next four
  weeks. It now reads the session each series runs, rather than dated sessions.
- Bookings does not depend on Programs: the series field is Programs' own and is absent when
  Programs is not installed.

## Amended 2026-12-22 (issue #909)

Decision 5 holds for a member too. A member reads, of a class they booked, the weekly class that
made it, and of that weekly class its session number alone (ADR 0402 amended 2026-12-22; the
owner rejected copying the number onto each class). `classToday` for a member answers the session
of each class they booked that day, or of the class (`classId`) or weekly class (`seriesId`) named;
no booked class, no session (before: every session of the week). Staff and the screen answer as
before, and may name a class by `classId` too. Programs reads `bookings.class` for this; Bookings'
coach limit on a class is on changes alone (`only: "changes"`), so the shared coach role's check
(ADR 0990) now refuses another part's writes of it, not its reads.
