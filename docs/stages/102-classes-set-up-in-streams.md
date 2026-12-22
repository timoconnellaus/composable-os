# Stage 102: Classes set up in their streams

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[1330](../adr/1330-the-timetable-is-changed-where-it-stands.md) (the timetable is changed where it
stands), [1350](../adr/1350-streams-group-classes.md) (streams, this stage's),
[0402](../adr/0402-staff-and-customers.md) (audiences) and
[1050](../adr/1050-a-record-is-made-by-hand-only-as-its-object-declares.md) (made by hand); the
skill `product-gym`; code: `packs/bookings` (`streams.ts`, `tools.ts`, `client/`,
`blocks/bookings-staff-timetable/`), `packages/ui/src/components/field-need.tsx`,
`products/gym/product.ts`. The design is the click-through in
`.kim/mockups/gym/classes-changes/` and the plan
`.kim/plans/2026-12-16-designing-from-the-users-objects-the-rules-and-a-review-of-t.md`.

Status: **built from the reviewed click-through on the owner's instruction of 2026-12-22 ("New
class setup: build it on a branch, because it's still only a mock-up"); awaits his review.** No
spec was agreed before the build. This file was written with the build and records what was built,
what was already there and what is left.

## Goal

The owner sets his classes up in the groups he thinks in: a stream ("Strength") holds its classes,
a class is added inside its stream with a row for each time it is on, and members see the stream
with the class.

## Decided by the owner

- One row per time with day buttons, as a repeating calendar event. A class at two times has two
  rows, each with its own days.
- A panel beside the page, which narrows so the page stays in sight, and a small card next to a
  class for quick changes. For now the card changes the coach only.
- Classes are grouped in streams, a class in one stream at most, and members see the stream. "Add
  class" sits inside each stream; no stream is asked for afterwards.
- The panel must not squash the week on a 1280 laptop: the title on one line, the booking count
  not cut off.
- A class can use the same session every day; separate days is the default.
- In the program builder's Add box a session's row opens (its arrow, or the right arrow key) to
  its blocks, each with its own Add, and this program's other days are listed first.
- Every form says which fields are required and which are optional, in grey words after the
  label.
- Few words on a screen: nothing explains what the layout shows.

## What was already built (found on the branch this one started from)

- The rows of times with day buttons (`WeeklyTimes`), in the "New weekly class" form.
- The panel beside the page (`SideDock`, `DockPanel`) and the class's small card with its coach
  (`class-card.tsx`), on the staff week; the week's title and booking count at a laptop's width.
- "Same session every day" on a class's program, off unless chosen (stage 100).
- The Add box's session rows that open to their blocks, this program's other days first
  (stage 100, `palette-box.tsx`). Checked in the code, not changed.

## What was built

**Data** (`packs/bookings/index.ts`; no migration, a pack's objects are `x_*` tables).
`bookings.stream` (name, colour, icon, order) and `classtype.stream`. A stream's name and look, and
a class type's name, order and stream, are public (ADR 1350, decision 4).

**Operations** (`packs/bookings/tools.ts`).

| Operation | What it does |
| --- | --- |
| `x.bookings.streams` | Staff's set-up read: each stream with its classes and their weekly times, the classes in no stream, and the rooms. Permission `bookings:timetable`. |
| `x.bookings.classAdd` | Adds a class in a stream: the class type and a weekly class for each time, all or none. Refuses a name a class that is on has, and the same day and start twice. Permission `bookings:timetable`, risk `write`. |
| `x.bookings.day`, `timetable`, `classGet` | Each class now carries its stream (name, colour, icon), or none. |

**Screens.** The staff timetable (`bookings/timetable`) has a Calendar and Classes switch for
staff, never a coach. Classes lists each stream with its classes and when each is on, then the
classes in no stream. A stream's own "Add class" opens the new class's panel with the stream set;
a stream opens to its name, colour and icon, with Remove stream; a class opens to its name and its
stream, where it can move to another. A gym with no stream adds a class on its own, and one with
no class is asked for its first. On the week a class in a stream has its colour down its chip, and
its card names the stream. Members read the stream before the length and coach on the web and app
timetables.

**Shared parts.** `FieldNeed` (the grey word required or optional inside a label), the same file
as on `timoconnellaus/gym-setup-build`, and its block `ui-field-need`. The made-by-hand New form
(`create-record-dialog.tsx`) uses it on every field in place of the red star.

**Product.** Streams are listed in the gym's Class settings.

## Decided by this build, open to override

1. A stream is above the class type, not the weekly class: "Hips and Hammies" is a class type in
   the Mobility stream, and each of its times is a weekly class.
2. Streams are on the timetable's Classes view, a list, and not on a plan of weeks: the plan with
   its bars is Programs' screen and was left to the build that is changing it.
3. A new class asks for its name, days and times, class capacity and first date, and offers a
   location. Class capacity starts empty: nothing is guessed.
4. A name another class has is refused whatever the case of its letters.
5. Removing a stream is one press with no question: its classes stay on, and the stream is in the
   Trash for 30 days.
6. A class's times are read, not changed, in its panel.
7. A new class is kept only by its Add button; Escape or the cross adds nothing (the review's
   item 13). There is no "not added" message with Undo yet.
8. A tick box on a New form says neither required nor optional.

## Not built, from the click-through

- The plan: streams with their classes down the side and the weeks across, bars pulled and slid.
- The calendar on a true hour scale, a class dragged to another day or stretched, and the one
  question after a move (only this week, or every week from a date).
- Changing a class's days and times once it is on, ending a class, cancelling one date from its
  card (stage 99's operations: `weeklyChange`, `weeklyEnd`, `classChange`).
- Close the gym from the timetable, with the classes and bookings it cancels shown first.
- A location added in place from a class, and the calendar's filter by location and coach.
- The phone's strip of the week's days, and moving a class with no typing.
- Undo after adding a class or a stream, and reordering streams and classes by dragging.
- A stream's picture, and "See it as a member".
- Streams on the Programs plan and in the program builder.
- Area in place of room, and the coach off the weekly class (stage 99 steps 2 and 4).

## Steps

1. Data and operations: the stream, a class type's stream, the set-up read, `classAdd`, the
   stream read with a class.
2. `FieldNeed` and the New form's required and optional words.
3. The timetable's Classes view, the panels, the stream on the week and for members.
4. The product, the docs pages and the pictures.

## Acceptance criteria

- On the timetable a member of staff switches to Classes, presses a stream's Add class, fills a
  name, two rows of times and a capacity, and the class is in that stream with both times; no
  stream was asked for.
- A coach sees no switch and is refused `streams`, `classAdd` and making a stream.
- The public's timetable gives a class its stream; a stream deleted leaves the class on, in none.
- `node apps/screens/scripts/check-class-setup.mjs` passes at 1024 (a 1280 laptop's page beside
  the menu) and 390.

## Status

Built on the owner's instruction of 2026-12-22, on branch `timoconnellaus/class-setup-build`; not
reviewed.

- **Step 1** — built — commit 102c7af72 — The stream, a class type's stream, `streams`, `classAdd`, the stream read with a class; tests in the pack and the real host

- **Step 2** — built — commit 6e56bdaf7 — `FieldNeed`, its block, and the New form's required and optional words

- **Step 3** — built — commit b35481cdb — The timetable's Classes view, its panels, the stream on the week and for members; the browser check at 1024 and 390

- **Step 4** — in progress — branch `timoconnellaus/class-setup-build` — Streams in the gym's Class settings, the product skill, ADR 1350, the docs pages and pictures
