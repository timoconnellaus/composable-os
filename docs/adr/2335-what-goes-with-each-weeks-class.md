# ADR 2335: What goes with each week's class

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Extends [ADR 0500](0500-recurring-a-weekly-rule-in-local-time.md) (recurring).

## Context

A second coach on Tuesday's class is there every Tuesday. The host makes each week's class from the
series, and knew nothing of the records that point at one.

## Decision

1. **`recurring.also` names an object whose records go with a made one.** A record marked `every` is
   given to each class the host makes after it.
2. **Each person is judged by the last class they were on or were taken off**, not by the class
   before. Somebody busy one week is there again the next, whoever else gave that class or stood in
   for them. One taken off this week only is there again next week, and one taken off every week is
   not put back.
3. **They are put on after the class is stored** (`recurring.join`, the host's own step), because
   they are on shifts at its times. A class is never held up by who else gives it.
4. **Somebody busy at that time, or who has left, is left off** and the rosterers are told, as they
   are for a class's own coach.
5. Staff who put a second coach on every week are told how many of the classes already made were left
   out because that coach was on something else.
