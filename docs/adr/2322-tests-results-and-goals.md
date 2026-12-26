# ADR 2322: Tests, results, percentages in kilos and goals

Status: accepted, 2026-12-26 (stage 172). Amends
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (percentages in kilograms) and builds on
[ADR 2320](2320-a-private-record-their-coach-may-write.md).

## Decision

1. **A test is a record the gym makes** (`programs.test`): a name, how it is measured, which way is
   better, how many weeks until it is done again, and whether only coaches add results. None to
   start with.
2. **A result is one record** (`programs.result`), of a test or of a whole workout, kept as one
   number that sorts: rounds and reps as rounds times 1,000 plus the reps, a time in seconds. One for
   each test a day, and one for each session. Saving again changes it. It is an ordinary record of the gym's, as a
   logged set is: staff who read training read it.
3. **A session's workout has one result** when its last scored block is for time or for as many
   rounds as possible. The same work is found again by what is in it, not by its name, so "last time"
   follows the workout from one program to another.
4. **A percentage shows in kilos to whoever does the set**, member or coach, by the same read: of
   their best one-rep max in the 90 days before the session, or, with none in those days, their best
   before it. It is rounded to the nearest weight the gym's plates make (`plateStep`, 2.5 kg to start).
   With no best, the percentage is shown.
5. **A goal is `programs.target`**, called "Goal" on every screen (`programs.goal` was taken by the
   weekly goal). Words, or a number in an exercise or a test, perhaps by a day. Private to the person
   and their coach, either of whom sets one.
6. **Reached is worked out, not stored,** for a number: the first day a set or a result met it.
   Deleting that set takes it back. A goal in words is ticked by whoever set it or by the member. A
   number already met is refused.

## Considered

- **Sending the member's screen the percentage and letting it do the sum.** Two screens would round
  two ways.
- **A stored "reached" date.** It would stay after the set it came from was corrected.
- **Goals the whole staff read.** People write why they train in them.
