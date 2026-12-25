# ADR 2241: A free cancel until the night before

Status: accepted, 2026-12-25 (stage 164; [the spec](../stages/164-late-cancels-and-no-shows.md)). Adds to
ADR [2130](2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md).

## Context

"4 hours before" a 6 am class is 2 am. Nobody cancels then, so a business says "by 9 pm the night before"
for its early classes and keeps hours for the rest. A window could already end at a clock time a day
before, for every class of a kind, but not for the early ones alone.

## Decision

1. **A window's moment may have a `nightBefore`**: what starts before one clock time has its moment at
   another clock time on the evening before. Everything else keeps `minutesBefore`.
2. Both times are local to what was booked, in its own time zone, so they hold across a clock change.
3. **A kind of class with its own time before keeps it**, early or not, unless it has its own night rule
   too (`unless`). The more particular setting wins.
4. The rule is part of the window itself. The timetable, the preview, the cancel and the refusal all read
   it from the same place.

## Consequences

- Any window may use it, not only a cancel's.
- Both numbers must be set. With one missing there is no night rule.

## Not done

Different nights for weekdays and weekends.
