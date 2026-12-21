# Stage 100: The class program builder

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[1290](../adr/1290-class-programs-follow-the-timetable.md) (class programs follow the timetable)
and [1300](../adr/1300-the-class-program-builder.md) (the class program builder); the skill `product-gym`; code: `packs/programs` (`library.ts`,
`tools.ts`, `client/`, `blocks/programs-builder/`), `products/gym/product.ts`. The agreed pictures
are the mock-ups in `.kim/mockups/gym/class-programs/`.

Status: **built from the approved mock-ups on the owner's instruction of 2026-12-21; awaits his
review.** No spec was agreed before the build. This file was written with the build and records what
was built and what it decided on its own; where the mock-ups and the owner's list differ, the list
won. No new ADR was written: the decisions an ADR would hold are under "Decided by this build, open
to override".

## Goal

A coach writes a class's program on one full screen, adds blocks, exercises and whole sessions from
one search box, keeps the blocks and sessions worth using again in a library, and lines up the
class's next program from the plan.

## Decided by the owner

- The builder for one class's program fills the screen.
- A class has one active program, and the next one waits in its queue with a start date. "Next
  program" on the plan, at the end of the class's last program, opens the same search box with the
  start date set to the day after the current program ends.
- One Add box in the style of a command palette (Cmd K): one search over the library's blocks, the
  exercise bank and sessions, each kind with its icon. Enter adds and closes, Shift Enter adds and
  stays; the icon buttons "Add" and "Add another" do the same.
- A block just added shows Undo on its row; Cmd Z takes back the last add.
- "Save to library" on a block or a session. When the library already has one of that name, the
  coach is warned and chooses "Use that one", "Update it" or "Save as new".
- Screens never say "copy" or "commit". Library blocks are made on a separate Library screen.
- Added 2026-12-20: a class can use the same session every day (an option on its program); a
  session's row in the Add box opens (its arrow, or the right arrow key) to show its blocks, each
  with its own Add; this program's other days are listed first.

## What was built

**Data** (`packs/programs/index.ts`, no migration: a pack's objects are `x_*` tables).
`programs.libraryitem`: a block or a session kept by name, its kind and its layout. A program
carries `sameSession`.

**Operations** (`packs/programs/tools.ts`, each with schemas, a permission and a risk class).

| Operation | What it does |
| --- | --- |
| `x.programs.libraryFind` | One search over library blocks, library sessions, the bank's exercises and, given a program, that program's other sessions. Best match first; the program's own sessions first among equals and when nothing is typed. |
| `x.programs.librarySave` | Saves a block or session by name. Answers `same` with the one already there (same name, else the same exercises) until told to use it, update it or save as new. |
| `x.programs.classNext` | Queues a class's next program from a start date: an existing program, or a new one of 8 weeks. Refuses a start before this week. A program another class runs is queued as its own program, made from the source's published version when it has one. |
| `x.programs.classRefresh` | After Publish, brings the class's dated sessions up to the published version. |
| `x.programs.classUnqueue` | Takes a queued program back off (Undo on the plan). |

A tool deletes nothing itself: the host holds a tool's delete for a person's approval, so
`classRefresh` and `classUnqueue` name the sessions (and the program) to delete and the person's own
call deletes them (`packs/programs/client/index.ts`).

**Parts that assume no class** (`packs/programs/blocks/programs-builder/`): `palette-box.tsx` (the
search box: results, rows that open, Add and Add another), `add-palette.tsx` (the Add box over
`libraryFind`), `save-to-library.tsx`, `session-reads.tsx`, the session body's Add places and block
tools (`class-session.tsx`), `library-screen.tsx`, `use-add-box.ts` (the add, Undo on its row and
the keys, as one hook the class builder and the Library editor both use; whether sets are written
without loads is passed in), and `packs/programs/client/library.ts` (adding, removing and replacing
blocks in a layout). What is a class's own sits at the edge: `class-builder.tsx`
(the class's queue, Publish, Same session every day), `class-plan.tsx` and
`next-program-palette.tsx`.

**Screens.** The class program builder (an editor, full screen); Plan (a calendar of weeks, one row
per class, under Programs); Library (a list with its editor, under Programs). Both new screens are
in the Gym product's Programs place.

## Decided by this build, open to override

1. Sessions stay numbered (ADR 1290), not tied to the class's days. "Same session every day" is an
   option on the program (its menu): every class that week runs session 1.
2. Publish stays. A program queued before it is published waits with no sessions and reads "Not
   published" on the plan.
3. In the class builder the Add places replace "+ Block"; a block's kind is set from its menu. The
   "+ Add exercise" inside a block is unchanged (where an exercise joins an existing block is the
   owner's to decide). A new bank exercise and progressions are made there, not in the Add box.
4. Save to library asks when the name is already there, else when the exercises are the same.
   "Update it" is not offered when the two are identical. A name is used once per kind.
5. The Add box lists the best match first; this program's other sessions come first among equals.
6. The tools delete nothing (above). `x.programs.phaseDelete`, older than this stage, does the same
   since 2026-12-22 (issue #908): it puts the replacement in every working copy and on the phase,
   and names the phase (`deletePhaseId`); the person's own call deletes it (the owner agreed,
   2026-12-22), and the host refuses it while a working copy still names the phase (ADR 1340).
7. "Next program" with a program that some class already runs queues a copy of it; a new one is 8
   weeks long.
8. The word "library" now means two things in Programs: whole programs saved to reuse (the Program
   library, ADR 1280) and this stage's blocks and sessions.

## Rules settled after the first review (2026-12-21)

- **Undo on a row.** A block added from the Add box keeps Undo on its row until that block is itself
  changed, the Add box is opened afresh, or the coach leaves the session (the agreed mock-up's
  rule). A change to another block does not take it away.
- **Today is the gym's day.** `classRefresh`, `classUnqueue`, `classNext` and the Plan count weeks
  from today in the organisation's time zone (`settings.get`), not UTC. The pack is granted
  `settings.get` for this. The older tools (`classQueue`, `classToday`, `today`, `standing`, a
  class's set in `logAdd`) count it the same way for staff and automations since 2026-12-22. A
  member's call, a screen's (`screenClass`) and a coach's (the Coach role has no `records:read`)
  cannot read the time zone and keep UTC's day; a member's screens pass their own date.
- **No start in the past.** `classNext` refuses a start before this week, and the Plan offers none.
- **The next program in the box says when it runs**, so two programs of one name can be told apart
  once one is planned. Two unplanned programs of one name and class still read alike.
- **Publish refuses an empty block**, in both builders, and names the block. An empty block may be
  built while editing. Since 2026-12-22 the host refuses it too, at `record.publish` and
  `record.schedulePublish`, whoever publishes (the layout's rule `noEmptyBlock`, ADR 1340); the
  builders keep their own check and message.
- **A failed update of the class's sessions after Publish is shown**, with Try again. The update is
  still the builder's call, not the host's.
- **Save to library.** "Save as new" under a name the library has asks for another name once, then
  saves. The dialog says "same exercises" only when they are the same.
- **The Add box searches once for a typed word** (after a pause of 200 ms), and `libraryFind` reads
  a fixed number of times whatever the number of classes and programs.
- **An add that does not all fit** (a session holds 10 blocks) says how many went in.
- **A deleted library item** can be brought back with Undo (U20; it is in Trash for 30 days).
- **"Same session every day" and coverage.** No screen draws a coverage chart for a class program
  today; the counts it would read (`classSessionCounts`) now count every class of a week at
  session 1 when the option is on.

## Open issues worked on after the build (2026-12-22)

- **#907** (a weekday or a load in a class program): the pack's own writes refuse one or write none
  (`draft` for a class, `programCopy`, `classNext`). Since 2026-12-22 (the owner: "Yes, do it")
  the host refuses them on every create and update that writes the layout or the kind, on a
  restore and at publish (the layout's rules `classNoWeekday` and `classNoLoad`, ADR 1340). The
  tools keep their own check first, so a tool of several writes never stops half way.
  Consequences on record (ADR 1340): a class program that already holds a weekday or a load
  cannot have its layout written or be published until all of them are gone in one write
  (`classMove` is refused while any load is left), and a class version from before ADR 1290 cannot
  be restored.
- **#908** (deleting a phase): `phaseDelete` deletes nothing itself (decision 6); the owner
  agreed on 2026-12-22 that the person's own call deletes it. Since then the host refuses
  `record.delete` of a phase while a live program's working copy names it, naming the programs
  (the layout's ref declares `refuseDelete`, ADR 1340). `phaseDelete` also writes the replacement
  on the phase (`replacedBy`), which it keeps in the Trash, and `record.restoreVersion` of a
  version naming the deleted phase writes its replacement (following a replacement deleted in
  turn) and lists it in `replaced`. A phase deleted with no replacement still refuses that
  restore, as before.
- **#909** (a member's `classToday`): not changed. A member reads neither a weekly class nor a
  class's weekly class, so the host would have to open one of them to members (the owner's call).
- **#910** (the picker adds one exercise twice): an exercise under Recent and All is one choice.

## The Coach role today (pinned by tests, not decided)

`apps/runner/test/programs-coach-class.test.ts` holds what a coach can and cannot do, as it stands.
Nothing was loosened or tightened.

- A coach sees neither Plan nor Library, and cannot read, list, write, publish or make a class
  program.
- `classQueue` is refused. `classNext` and `classUnqueue` are on the role's list of operations only
  because they ask for `programs:assign`; called by a coach they fail on their first read (refused,
  or not found). `classRefresh` answers that nothing was refreshed.
- `libraryFind`, `librarySave` and every read and write of `programs.libraryitem` are refused.
- A staff member without the role does all of it except Publish, which is a publisher's.

Who may see and edit the library, and whether the class-queue tools should be on the coach's list
at all, are the owner's to decide.

## Waiting on the owner

- Whether the host brings a class's sessions up to date on every publish (a behaviour), in place
  of the builder's call.
- Whether the copy `classNext` makes arrives published, and what it is called.
- Whether a library name is unique ignoring case as a host rule (ADR 0864 would need extending).
- Two people writing one library item or one class's queue at once: the last write wins.
  `record.update` checks a record's state (`from`, `while`), not its version, so there is nothing to
  guard these writes with yet.

## Out of scope

- A program with more sessions a week than the class has days (to settle).
- The planner panel's button opening the same Add box (to settle).
- One builder for class and client programs.
- A coverage chart on a class program's screens (none is drawn today).
- Pulling a bar on the plan, streams on the plan, pressing an empty week.

## Steps

1. Data and operations: the library, the next program in a class's queue, Same session every day.
2. The builder, full screen, with the Add box, Undo on the row and Cmd Z.
3. "Next program" on the plan.
4. "Save to library" and the Library screen.
5. The journeys end to end, the docs pages and the pictures.
6. The fixes from the owner's second pass and the code review.

## Acceptance criteria

- A coach opens a class's program, presses Cmd K, types an exercise and presses Enter: the block is
  there with Undo on its row, and Cmd Z takes it back.
- Shift Enter adds and leaves the box open; a session's row opens to its blocks.
- Saving a block under a name the library has asks which of the three to do.
- "Next program" on the plan queues a program from the day after the current one ends, and Undo
  takes it back.
- A block made on the Library screen is found in the Add box.
- `apps/app/e2e/class-program-builder.spec.ts` passes.

## Status

Built on the owner's instruction of 2026-12-21, on branch
`timoconnellaus/overnight-program-builder`; not reviewed.

- **Step 1** — built — commit a9c864574 — The library object, `sameSession`, `libraryFind`, `librarySave`, `classNext`, `classRefresh`, `classUnqueue`, their tests

- **Step 2** — built — commit 13b894d30 — The full-screen builder, the Add box, Undo on the row, Cmd Z

- **Step 3** — built — commit ca51255d7 — The Plan screen and Next program

- **Step 4** — built — commit ca51255d7 — Save to library and the Library screen

- **Step 5** — built — commit 988e39277; commit 3b5509b67 — The end-to-end journeys, the docs pages, the builder's picture

- **Step 6** — built — commit 222226b72 — The second pass and the code review's fixes: the rules above, the Coach role's tests, the shared Add box hook

- **Step 7** — built — commit 714999edb; commit 89234ebc8; commit eff7aa81e — The host's rules on a program's layout (ADR 1340, issue #907 and Publish's empty block): every write and publish checked, whoever calls

- **Step 8** — built — commit 714999edb; commit 89234ebc8; commit eff7aa81e; commit 0c75652d2 — Deleting a phase (ADR 1340, issue #908): the host refuses it while a working copy names it, and a restore names its replacement
