# ADR 1381: Crews and whole days in Jobs

Status: accepted, 2026-12-22.

Amends [ADR 0756](0756-the-jobs-pack.md) (Jobs gains a crew record and a booking for whole
days). Records the rules [stage 104](../stages/104-tradies-first-version.md) step 7 built; its
screens follow.

## Context

The owner chose a schedule with one row for each crew, not each person (2026-12-22, choice 4): a
plumber and an apprentice in one van are one row, and a painter who works alone is a row of
their own. The same plan asks for a job booked for whole days (a painter on one site for a week)
to show as one bar.

Jobs already had the visit and the crew place: each person on a visit holds a shift at its time,
so the host refuses anyone in two places at once and moves the crew with the visit (ADR 0751).
Nothing said who usually goes out together, and a visit had one start and one end.

## Decision

1. **A crew is a record of who usually goes together** (`jobs.crewteam`, named for its vehicle
   or its person, with `jobs.crewmember` for each person and who leads). A person is on one
   crew. It is set-up data: it grants nothing and holds no time.
2. **A visit is still booked to people.** `bookVisit` and `bookDays` take a crew and put its
   usual people on the visit as crew places, the crew's lead leading. Clashes, time off and
   qualifications stay the host's rules on those places. A visit keeps no link to the crew, so
   taking the apprentice off one visit, or a change to the crew next month, rewrites nothing.
3. **The schedule's rows are worked out, not stored.** The client groups the roster's crew
   places by the crew each person is on (`crewsOfWeek`); a person on no crew is a row of one.
   A visit two people of one crew are on shows once.
4. **Whole days are one visit a day.** `bookDays` books a visit for each working day given, all
   or none, each marked `wholeDay` and sharing a `span`. The client draws the days that follow
   each other as one bar (`dayBars`). One long visit across the nights was not chosen: its crew
   places would be shifts of several days, which would put the nights on the roster and in the
   timesheet, and one wet day could not be moved alone.

## What it is not

- Not stage 14's teams, which group staff for what they may see and are not built. A crew says
  nothing about access.
- Not Rostering's roles or usual hours. Who is on a crew on a given day follows usual hours and
  time off when stage 104 step 8 builds them; until then a crew is its usual people.

## Consequences

- A crew account reads neither record; the office's schedule does.
- A crew's working day is given by the caller of `bookDays` until usual hours exist.
- A business with no crews set up sees one row a person, as before.
