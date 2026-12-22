# ADR 1680: Sessions run in turn, and a target as the coach wrote it

Status: proposed, 2026-12-22. Asked for by the owner after a gym's own programs were checked
against the builder; the choices below are the builder's and not yet agreed by him.
Builds on [ADR 1290](1290-class-programs-follow-the-timetable.md) (a class
program's sessions by number, a class type's queue), stage 100 ("Same session every day") and
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (programs are data).

## Context

Three things a gym's real programs needed that the builder could not hold.

1. A class that rotates more sessions than it has classes in a week: four sessions over three
   classes, so each class takes the next and the list starts again after the last. A class
   program's week had sessions 1, 2, 3 and each weekly class ran one number every week, so the
   coach had to write twelve sessions by hand, each of the four three times.
2. A target the sets cannot say: "8-12 sec", "10 with a 10 sec hold on the last rep", "60 sec to
   settle, then 5 x 5 sec squeeze", "1+1". The layout already had a place for the coach's wording
   (`rx`, which the gym's TV shows in place of the sets), but `programSave` could not write it,
   `programGet` did not return it (so a read then a save dropped it) and the builder had no field.
3. A level with more than three exercises: four or five choices in one level.

## Decision

1. **A class program has a setting, "Sessions run in turn" (`inTurn`),** beside "Same session
   every day". The two are never both on: the builder turns one off when the other goes on, and
   the host treats a program with both as "Same session every day".
2. **The list is the sessions the program writes, in order,** across its weeks (a repeating week
   adds none). A coach who wants four sessions in turn writes one week of four.
3. **A week has as many slots as the highest session number a live weekly class of the class type
   names.** Classes that name the same number (a morning and an evening class on one day) share a
   slot and run the same session. Slot 1 of week 1 takes the first session, slot 2 the second,
   and so on through the weeks, starting again after the last.
4. **It runs the fewest weeks that end on the list's last session** (four sessions over three
   slots: four weeks; four over two: two weeks). Queued again, the same program carries on where
   it stopped, so a rotation that lasts a term is the program queued for each run.
5. **The turn goes by the calendar, not by the classes held.** A class that does not run
   (cancelled, a public holiday, a closed day) misses its session. Every later date keeps the
   session it had, and the missed session comes round again in its place in the list.
   - Why: the coach can publish the dates of each session ahead, members who read the week ahead
     are not told something that changes, and two classes that share a slot never drift apart
     when only one of them is cancelled. Cancelling a class changes nothing else.
   - What it costs: a session can be missed for one turn. A coach who wants it sooner moves it by
     hand in the builder.
6. **The sessions are dealt when the program is queued or its new version reaches the queue**
   (`assign`, `classNext`, `classRefresh`), from the timetable as it is then. After the class
   type gains or loses a slot, publishing the program again deals the weeks to come afresh; weeks
   already run are left as they ran.
7. **`programSave` takes `rx` on an exercise and `programGet` returns it,** an empty one too (it
   says no target is shown at that choice). The sets stay the nearest numbers: they are what a
   set is logged against. The builder's open card has a "Target as written" line under the note,
   and a closed card shows the wording in place of the sets, as the TV does.
8. **A level, and an item's exercises for everyone, hold up to five exercises** (were three).

## Not done here

- `programSave` does not set "Sessions run in turn" or "Same session every day": a person turns
  them on in the builder.
- The builder's Plan still names each weekly class's session by its number; with sessions in turn
  the name of the session a date runs is on the session itself.
