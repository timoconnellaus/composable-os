# ADR 1280: Online programs, and course access from a membership

Status: accepted, 2026-12-12 (stage 93 step 19).

Amends [ADR 0488](0488-the-subscription-access-source.md) (the `subscription` access source) and
[ADR 0448](0448-programs-the-layout-assignments-and-the-log.md) (Programs' layout and
assignments). Records the owner's decisions 32 to 39 of stage 93, made in the interview of
2026-12-12.

## Context

The owner wants online programs: each person follows the program on their own, starting the day
they join, and the program is sold in every way a course is sold. One of those ways is being
included with a gym membership. Stage 42 already shipped most of this:

- a program kind for an online course's sessions;
- Courses' session lessons;
- the automation that assigns a course's programs to a student when they first open it.

Three things were missing:
- a person's sessions done in order on any day;
- a member picking their own starting level;
- access to courses from a membership.

## Decision

1. **Online is the `course` kind, relabelled.** Everything a person reads calls it Online. Its
   stored key stays `course`: the platform has no rename for a select option, and a migration of
   pack records is not worth a label. `programSave` also accepts `online`. An online program is
   assigned to a person only, never to a class type.
2. **Its set-up is on the program and published with it:** `sessionsPerWeek`, `where` (home or
   gym) and `startLevel`. `startLevel` is one of:
   - `pick`: each person picks;
   - `first`: everyone starts at the item's first level;
   - `test`: a test on day 1. This is refused by `programSave` and `assign` until stage 93
     step 3's assessments are built.
3. **Numbered sessions.**
   - `assign` numbers every assignment's sessions 1, 2, 3 in order (`number`).
   - An online program's assignment is `numbered`. Each session's date is only a suggestion,
     spread by `sessionsPerWeek` from the start.
   - `today` answers a numbered assignment with its next session not done, plus any marked done
     that day, never by date.
   - A class's or a person's own program still lists sessions by their dates. "Done on any day"
     holds for those too, since logging and marking are not tied to the date.
4. **`levelPick`** (member, or staff for one). It sets a starting level once, on a progression
   that an active online program assigned to the person names, where that program's
   `startLevel` is `pick`. It writes a move. Afterwards the level moves as ADR 1270 says.
   `levelCounts` answers an online program like a class: its people at each level.
5. **Reuse.**
   - `programCopy` makes a working copy whose `copiedFrom` names the source.
   - `library` on a program is "Save to library".
   - A library program is given to several people by `assign`, unchanged.
   - Nothing is grouped automatically.
6. **Course access from a membership** (platform). The `subscription` access source may name
   another extension's plan object (`plans: "memberships.plan"`). It gives nothing while that
   extension is not installed, and the host checks it once it is. A new option, `where`, names a
   yes-or-no field of the plan: only subscriptions to plans with it on give access.
   - Courses declares `{ plans: "memberships.plan", where: "includesOnline", covers: "all" }`.
   - Memberships gains the plan field "Includes online courses".
   - Because the source covers every course, a chosen plan gives every online course, online
     programs included. Choosing which courses a membership covers would need a cover narrower
     than `all`, which no business has asked for.

## Consequences

- The ways a course is sold (bought once, a bundle, the course plan with its trial, a chosen
  membership) all reach an online program through Courses' existing join.
- Coached online (one person's program billed monthly, with check-ins) needs its own design and
  is not built.
- Screens with no agreed frame are not built: the online set-up page, the member's level picker
  and the library start. The builder has plain controls for the set-up and "Save to library"
  until the program sheet draws them.
