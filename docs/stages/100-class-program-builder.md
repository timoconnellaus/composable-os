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
| `x.programs.classNext` | Queues a class's next program from a start date: an existing program, or a new one of 8 weeks. |
| `x.programs.classRefresh` | After Publish, brings the class's dated sessions up to the published version. |
| `x.programs.classUnqueue` | Takes a queued program back off (Undo on the plan). |

A tool deletes nothing itself: the host holds a tool's delete for a person's approval, so
`classRefresh` and `classUnqueue` name the sessions (and the program) to delete and the person's own
call deletes them (`packs/programs/client/index.ts`).

**Parts that assume no class** (`packs/programs/blocks/programs-builder/`): `palette-box.tsx` (the
search box: results, rows that open, Add and Add another), `add-palette.tsx` (the Add box over
`libraryFind`), `save-to-library.tsx`, `session-reads.tsx`, the session body's Add places and block
tools (`class-session.tsx`), `library-screen.tsx`, and `packs/programs/client/library.ts` (adding,
removing and replacing blocks in a layout). What is a class's own sits at the edge: `class-builder.tsx`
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
6. The tools delete nothing (above). `x.programs.phaseDelete`, older than this stage, has the same
   fault and is not changed here.
7. "Next program" with a program that some class already runs queues a copy of it; a new one is 8
   weeks long.
8. The word "library" now means two things in Programs: whole programs saved to reuse (the Program
   library, ADR 1280) and this stage's blocks and sessions.

## Out of scope

- A program with more sessions a week than the class has days (to settle).
- The planner panel's button opening the same Add box (to settle).
- One builder for class and client programs.
- The coverage chart reading "Same session every day".
- Pulling a bar on the plan, streams on the plan, pressing an empty week.

## Steps

1. Data and operations: the library, the next program in a class's queue, Same session every day.
2. The builder, full screen, with the Add box, Undo on the row and Cmd Z.
3. "Next program" on the plan.
4. "Save to library" and the Library screen.
5. The journeys end to end, the docs pages and the pictures.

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
