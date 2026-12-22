# ADR 1680: Sessions in turn ("Next session every class"), and a target in the coach's words

Status: proposed, 2026-12-22. Asked for by the owner after a gym's own programs were checked
against the builder; the choices below are the builder's and not yet agreed by him.
Amends [ADR 1290](1290-class-programs-follow-the-timetable.md) (a class
program's sessions by number, a class type's queue), stage 100 ("Same session every day") and
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (programs are data).

## Context

Three things a gym's real programs needed that the builder could not hold.

1. A class that rotates more sessions than it has classes in a week: four sessions over three
   classes, so each class takes the next and the list starts again after the last. A class
   program's week had sessions 1, 2, 3 and each weekly class ran one number every week, so the
   coach had to write twelve sessions by hand, each of the four three times.
2. A target the sets cannot say: "20-30 sec", "12, the last one held for 8 sec", "45 sec
   easy, then 4 x 6 sec hard", "2+1". The layout already had a place for the coach's wording
   (`rx`, which the gym's TV shows in place of the sets), but `programSave` could not write it,
   `programGet` did not return it (so a read then a save dropped it) and the builder had no field.
3. A level with more than three exercises: four or five choices in one level.

## Decision

1. **A class program has a setting, "Next session every class" (`inTurn`),** beside "Same session
   every day". The two are never both on: the builder turns one off when the other goes on, and
   the host treats a program with both as "Same session every day".
2. **The list is the sessions the program writes, in order,** across its weeks (a repeating week
   adds none). A coach who wants four sessions in turn writes one week of four.
3. **A week's slots are the session numbers the class type's live weekly classes name,** each
   once, in order. Classes that name the same number (a morning and an evening class on one day)
   share a slot and run the same session. A number no class names (1 and 3, with 2 ended) is not
   a slot: it takes no turn, so no session of the list is dealt where no class runs. The first
   slot of week 1 takes the first session, the next slot the second, and so on through the weeks,
   starting again after the last.
4. **It runs the fewest weeks that end on the list's last session** (four sessions over three
   slots: four weeks; four over two: two weeks). Queued again, the same program carries on where
   it stopped, so a rotation that lasts a term is the program queued for each run.
5. **The turn goes by the calendar, not by the classes held.** A class that does not run
   (cancelled, a public holiday, a closed day) misses its session. Every later date keeps the
   session it had, and the missed session comes round again in its place in the list.
   - Why: the coach can publish the dates of each session ahead, members who read the week ahead
     are not told something that changes, and two classes that share a slot never drift apart
     when only one of them is cancelled. Cancelling a class changes nothing else.
   - What it costs: a session is missed for that turn of the list. A coach who wants it sooner
     moves it by hand in the builder.
   - This is a choice for the owner (stage 100, Waiting on the owner).
6. **A queue entry keeps the numbers it was dealt over** (`turnNumbers` on the entry, "1,2,3"),
   read from the timetable when it is queued (`assign`, `classNext`). A class added or ended
   afterwards moves nothing in that entry: not its weeks, not its end date, not the entry after
   it, not a session. What the gym sees:
   - A class added with a new number has no session in the running entry, as with any program
     whose week lacks that number; the queue names it as not running one.
   - A class that ends leaves its number's sessions in the entry with no class to run them, so
     that turn of the list is missed each week until the entry ends.
   - The next time the program is queued it is dealt over the timetable as it is then. To deal a
     running program afresh, a person takes it off the queue and queues it again.
7. **Publishing a new version deals the weeks to come again, over the kept numbers.** Weeks before
   this one are left as they ran, as for any class program. In this week and after, a session
   stays as it was run when its class has already been held (a live weekly class naming its
   number fell on a day of this week before today, or today at a time that has come in the
   gym's zone) or a member has logged a set in it, whatever
   the new deal gives its place; such a session is never named for deletion either.
8. **`programSave` takes `rx` on an exercise and `programGet` returns it,** an empty one too (it
   says no target is shown at that choice). The sets stay the nearest numbers: they are what a
   set is logged against. The builder's open card and open level have a "Target in words" line
   under the note, and a closed card shows the wording in place of the sets, as the TV does.
   An empty target saved as empty stays empty when its line is committed with no words; words
   cleared from a target that had some take it away, and the sets are read out again.
9. **A level, and an item's exercises for everyone, hold up to five exercises** (were three).

## Not done here

- `programSave` does not set "Next session every class" or "Same session every day": a person turns
  them on in the builder.
- The builder's Plan still names each weekly class's session by its number; with sessions in turn
  the name of the session a date runs is on the session itself.
