# Stage 102: Classes set up in their streams

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[1330](../adr/1330-the-timetable-is-changed-where-it-stands.md) (the timetable is changed where it
stands), [1350](../adr/1350-streams-group-classes.md) (streams, this stage's),
[0402](../adr/0402-staff-and-customers.md) (audiences) and
[1050](../adr/1050-a-record-is-made-by-hand-only-as-its-object-declares.md) (made by hand); the
skill `product-gym`; code: `packs/bookings` (`streams.ts`, `tools.ts`, `client/`,
`blocks/bookings-staff-timetable/`), `packages/core/src/recurring/` and ADR
[0500](../adr/0500-recurring-a-weekly-rule-in-local-time.md) (its note of 2026-12-22),
`packs/programs/blocks/programs-builder/class-plan.tsx`,
`packages/ui/src/components/field-need.tsx`, `products/gym/product.ts`. The design is the click-through in
`.kim/mockups/gym/classes-changes/` and the plan
`.kim/plans/2026-12-16-designing-from-the-users-objects-the-rules-and-a-review-of-t.md`.

Status: **built from the reviewed click-through on the owner's instruction of 2026-12-22 ("New
class setup: build it on a branch, because it's still only a mock-up"); awaits his review.** No
spec was agreed before the build. This file was written with the build and records what was built,
what was already there and what is left. The rest of the click-through (steps 5 to 10) was built
on his second instruction of the same day ("build the class setup design, not only the first
part").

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
the name, order and stream of a class type the public can book, are public (ADR 1350, decision 4
and its amendment). A class type booked by staff only is read by staff and by a member booked into
it.

**Operations** (`packs/bookings/tools.ts`).

| Operation | What it does |
| --- | --- |
| `x.bookings.streams` | Staff's set-up read: each stream with its classes and their weekly times, the classes in no stream, and the rooms. Permission `bookings:timetable`. |
| `x.bookings.classAdd` | Adds a class in a stream: the class type and a weekly class for each time, all or none. Refuses a name a class that is on has, and the same day and start twice. Permission `bookings:timetable`, risk `write`. |
| `x.bookings.day`, `timetable`, `classGet`, `mine` | Each class, and each of a member's bookings, carries its stream (name, colour, icon), or none. `day` also says whether a staff class is weekly, and the closure its date is in. |
| `x.bookings.classTimes` | Changes when a class is on, from a date: every time it is to have from then. A time left out ends the day before; a new one starts; `roomId` and `places` are set on every time. With people booked it changes nothing and answers `confirm` with the classes and bookings that move and that are cancelled; called again with that count it is done. Permission `bookings:timetable`, destructive, a person's act. |
| `x.bookings.classMove` | Moves one class to another day or time or makes it longer or shorter, alone or with its weekly class from its date. The same `confirm` answer first when people are booked. Permission `bookings:timetable`, destructive, a person's act. |
| `x.bookings.closeGym`, `openGym` | Closes the gym for a day or a run of days (a closure; its classes are cancelled), with the classes and bookings it cancels asked first; opens it again (the closure removed; what it cancelled stays cancelled). Permission `bookings:timetable`, destructive, a person's act. |

Each of the four is a person's act (`personApproves`): called by an assistant or an automation it
waits for a person's approval. The people booked are told by the automations already there
(`classChanged`, `classCancelled`): no message was added.

**Platform** (`packages/core/src/recurring`, ADR 0500's note of 2026-12-22). `recurring.change`
takes `preview` (nothing is written; the answer is the refusal `recurring_preview` with each record
it would move or cancel and how many follow it), `confirm` is left out when nothing booked moves,
and a weekday swapped for another in the same week moves that week's record to the new day with
its bookings, where it cancelled and remade it before. `recurring.*` is granted to a pack by the
object its input names.

**Screens.** The staff timetable (`bookings/timetable`) has a Calendar and Classes switch for
staff, never a coach. Classes lists each stream with its classes and when each is on, then the
classes in no stream. A stream's own "Add class" opens the new class's panel with the stream set;
a stream opens to its name, colour and icon, with Remove stream; a class opens to its name and its
stream, where it can move to another. A gym with no stream adds a class on its own, and one with
no class is asked for its first. On the week a class in a stream has its colour down its chip, and
its card names the stream. Members read the stream before the length and coach on the web and app
timetables, and on their own bookings.

A class's panel changes its times, location and class capacity from a date ("Change from", the
next Monday unless another is chosen), and ends the class; with people booked it asks once, with
how many bookings move and how many are cancelled.

Whoever sets classes up has the week on an hour scale (`hour-calendar.tsx`, `week-calendar.tsx`):
a class is as tall as it is long, with its stream's colour. It is dragged to another day or time,
or by its bottom edge to another length, in steps of 15 minutes; Escape leaves it. One question
follows a drop: only this week, or every week from that date. One class moved alone can be put
back with Undo for eight seconds. "Close the gym" asks for the first and last day and an optional
reason; a closed day says so over its column and opens again from there. With two locations or
more the week shows one alone. On a phone the week is a strip of its days (a dot where a day has
classes, red when closed, arrows to the weeks either side) over one day's hours. A coach keeps the
week in its bands.

Programs' Plan lists the classes under their streams, each stream by its colour and name in the
streams' order, the classes in none last (`class-plan.tsx`).

A chosen stream colour has a tick and a ring, and an icon on a light colour is near black
(`streamInk`).

**Shared parts.** `FieldNeed` (the grey word required or optional inside a label), the same file
as on `timoconnellaus/gym-setup-build`, and its block `ui-field-need`. The made-by-hand New form
(`create-record-dialog.tsx`) uses it on every field in place of the red star.

**Product.** Streams are listed in the gym's Class settings.

## Decided by this build, open to override

1. A stream is above the class type, not the weekly class: "Morning Mobility" is a class type in
   the Mobility stream, and each of its times is a weekly class.
2. Streams are on the timetable's Classes view, a list. The plan of weeks is Programs' Plan,
   which now groups its classes by stream; its bars are still a class's programs, pressed to open
   and added from the row. Pulling and sliding bars, a week pressed to open the calendar, and
   classes dragged between streams on the plan are not built.
3. A new class asks for its name, days and times, class capacity and first date, and offers a
   location. Class capacity starts empty: nothing is guessed.
4. A name another class has is refused whatever the case of its letters.
5. Removing a stream is one press with no question: its classes stay on, and the stream is in the
   Trash for 30 days.
6. "Change from" starts at the next Monday, so a change takes a whole week; today or any later
   date can be chosen.
7. A new class is kept only by its Add button; Escape or the cross adds nothing (the review's
   item 13). There is no "not added" message with Undo yet.
8. A tick box on a New form says neither required nor optional.
9. Changing the time of one day of a weekly class that is on several days makes that day a
   weekly class of its own, and its classes go to it with their bookings (`recurring.split`, ADR
   0500's note of 2026-12-22). The same holds in the panel when days are taken off one time and
   given as a new time, while the first time changes in nothing else. A day swapped at the same
   time, or a time changed on every day, moves them with their bookings too. (Before, that day's
   booked classes were cancelled.)
10. Undo is offered where it puts things back exactly: a class moved or stretched, alone or
    every week, and a class's saved change (its name, stream, times, location or capacity) when
    no time was ended or added and no class cancelled. A day that became a weekly class of its
    own goes back to its time and stays its own weekly class. A change that ends or adds a time
    or cancels a class, and a closure, are asked about first and not undone (U20, U11).
16. An empty half hour of the calendar pressed adds a class there: with more than one stream the
    streams are listed at the pointer first; the new class opens with that day and time, and a
    time pressed while it is open is added to it (the same time on another day joins its row).
    The empty times are pressed by pointer or finger; the keyboard adds a class from Classes.
11. Opening the gym again removes the closure; a class it cancelled stays cancelled, and the weekly
    classes of its days that were never made are made by the next run.
12. Only whoever sets classes up has the hour-scale week; a coach's week is unchanged.
13. The location filter lists the locations of the week's classes, and is not shown with one.
14. The four changing operations are a person's act: an assistant's call waits for approval.
15. Programs reads the streams with `record.list` and takes their colours from Bookings' client
    (`programs-builder` now lists `@composable-os/pack-bookings`).

## Not built, from the click-through

- On the plan: bars pulled and slid, a week pressed to open it in the calendar, a class dragged to
  another stream, each class's times under its name.
- Dragging on a phone (the phone has the strip and the day's hours; a class is changed in its
  panel), and the filter by coach.
- Cancelling one date from a class's card.
- A location added in place from a class.
- Undo after adding a class or a stream; reordering streams and classes by dragging.
- A stream's picture, and "See it as a member".
- Area in place of room, and the coach off the weekly class (stage 99 steps 2 and 4). Stage 99's
  steps were not needed first: its step 5 operations are this stage's `classTimes` and
  `classMove`, on the platform's `recurring.change`.
- A change from a date further ahead than classes are made (57 days) is not previewed past that
  horizon; a change from the middle of a week can leave that week with the old day and the new.

## Steps

1. Data and operations: the stream, a class type's stream, the set-up read, `classAdd`, the
   stream read with a class.
2. `FieldNeed` and the New form's required and optional words.
3. The timetable's Classes view, the panels, the stream on the week and for members.
4. The product, the docs pages and the pictures.
5. The platform: a previewed series change, and a weekday swap that moves the record.
6. A class's times changed from a date in its panel (`classTimes`), and End class.
7. One class or its weekly class moved (`classMove`), and the week on an hour scale with dragging.
8. Programs' Plan under streams.
9. Close the gym and open it again, Undo after one class moved, the location filter, the phone's
   strip of days.
10. The stream on a member's bookings, and the chosen colour's mark.

## Acceptance criteria

- On the timetable a member of staff switches to Classes, presses a stream's Add class, fills a
  name, two rows of times and a capacity, and the class is in that stream with both times; no
  stream was asked for.
- A coach sees no switch and is refused `streams`, `classAdd` and making a stream.
- The public's timetable gives a class its stream; a stream deleted leaves the class on, in none.
- `node apps/screens/scripts/check-class-setup.mjs` passes at 1024 (a 1280 laptop's page beside
  the menu) and 390.
- In a class's panel a time is changed from a date; with someone booked the page says how many
  bookings move before anything changes, and the booking is on the moved class afterwards.
- A class dragged to another day asks "only this week" or "every week from"; Escape while
  dragging asks nothing; a class that has started is not picked up.
- The gym closed for a day with someone booked asks first, cancels the class and the booking, and
  the day says Closed; opened again, the day no longer does.
- A coach is refused `classTimes`, `classMove`, `closeGym` and `openGym`.

## Picking this up (written 2026-12-22)

The branch is pushed and not landed: it waits for the program builder and the gym set-up to be on
main. It holds two merges of `timoconnellaus/overnight-programs-issues` (with main's move to AWS).

**Where it stands.** Reviewed by reading only at commit b8294bc34 and found safe. Main was merged
in after that (commit 02adbc362: the job report's PDF and the Build switch, one conflict in
`packages/core/src/product.ts`, both sides kept); on that head the full lint, the full typecheck
and the two bookings end-to-end specs pass.

**Left before it lands.**
1. The program builder's pull request, the side panel and weekly hours editor's, and the gym
   set-up's are on main first.
2. Merge main, keeping main's side of the side panel, weekly times and item sheet files; keep
   ADR 1350 and this spec.
3. Regenerate (the API contract, the docs pages, the products snapshot, the pictures), and run
   the checks below, the bookings end-to-end specs among them.
4. Open the pull request, wait for CI, squash merge.

**Open, the owner's to decide.** A scheduled class of a class type booked by staff only is still
on the public timetable under its own title, with no stream.

**For the review.**
- `recurring.split` is new platform code: the operation in
  `packages/core/src/operations/recurring.ts`, the hand-over in `seriesChanged`
  (`packages/core/src/recurring/index.ts`, `handTo`). A handed record is written with
  `checkReferences: false`, because the series it names is made in the same batch.
- Anyone, signed in or not, can read the name, order and stream of a class type they can book. One
  booked by staff only is read by staff and by a member booked into it (the owner, 2026-12-22;
  `public.when` with the new `{ field, is }` condition, ADR 0438). A scheduled class of such a
  class type is still on the public timetable under its own title: the owner's to decide.
- `classTimes`, `classMove`, `closeGym` and `openGym` are a person's act; a coach is refused them.

**Checks, and how they are run.**
- `pnpm lint` and `pnpm typecheck`; `pnpm cos ext check packs/bookings` and its tests.
- Core: `test/recurring.test.ts`. Real host: `apps/runner`, `vitest run --config
  vitest.node.config.ts test/bookings.test.ts test/bookings-coach-desk.test.ts`.
- The browser check of the screens, at 1024 and 390:
  `node apps/screens/scripts/check-class-setup.mjs [folder for pictures]`.
- End to end: `e2e/bookings-series.spec.ts` and `e2e/bookings.spec.ts`, desktop project. The
  phone project has no bookings test; the phone is checked by the browser check only.

**Known limits.**
- In the panel, a day taken off a time row and added as a new row keeps its bookings only while
  the first row changes in nothing else; otherwise that day's booked classes are cancelled (the
  question says how many first).
- Undoing a move that made a day its own weekly class puts its time back; it stays its own row.
- Opening the gym again leaves the classes the closure cancelled as cancelled.
- A change from a date past the 57 days classes are made ahead is not previewed past them.
- The class, stream and closing forms follow the shared rule for a form's fields (ADR 1317):
  only an optional field is marked, the button is never held back for a missing field, and each
  missed field says what it needs. Their forms switch the browser's own check off, because the
  weekly times' start time is still `required` for the browser in the shared part.

**Next, in the order the click-through gives.** The list under "Not built" above: the filter by
coach, dragging on a phone, the plan's bars and its link to the calendar, Undo after adding.

## Changed since

- **2026-12-25, stage 154** ([spec](154-a-timetable-members-can-read.md)). The panel that adds a class
  offers "One day" beside "Every week". A class and each date of it have labels, an online link and a
  note. Cancelling a class and closing the gym also ask what members read.

## Status

Built on the owner's instruction of 2026-12-22, on branch `timoconnellaus/class-setup-build`; not
reviewed.

- **Step 1** — built — commit 102c7af72 — The stream, a class type's stream, `streams`, `classAdd`, the stream read with a class; tests in the pack and the real host

- **Step 2** — built — commit 6e56bdaf7 — `FieldNeed`, its block, and the New form's required and optional words

- **Step 3** — built — commit b35481cdb — The timetable's Classes view, its panels, the stream on the week and for members; the browser check at 1024 and 390

- **Step 4** — built — commit 67a3463c8 — Streams in the gym's Class settings, the product skill, ADR 1350, the docs pages and pictures

- **Step 5** — built — commit d4a533dc4 — `recurring.change` previews, `confirm` optional, a weekday swap moves each week's record with its bookings; ADR 0500 amended; tests in core

- **Step 6** — built — commit 8854cab05 — `classTimes`, the class panel's times, location, capacity, Change from and End class; tests in the pack and the real host

- **Step 7** — built — commit 5ca963bc0 — `classMove` (ffa33a01a) and the week on an hour scale with dragging and the one question; the browser check drags at 1024

- **Step 8** — built — commit 59250a23b — Programs' Plan lists its classes under their streams

- **Step 9** — built — commit 4543b1e1e — `closeGym`, `openGym`, closed days, Undo, the location filter, the phone's strip; real-host test in 3f3e29703

- **Step 10** — built — commit 225055ab0 — The stream on a member's bookings; the chosen colour's tick and ring, dark ink on light colours

- **Step 11** — built — commit 1b17375b3 — `recurring.split` on the platform (ADR 0500 amended); `classMove` and `classTimes` use it, so one day's time changed on a class that is on several days keeps its bookings; core and real-host tests

- **Step 12** — built — commit 0d2c84435 — An empty half hour of the calendar adds a class there; Undo after a class moved every week and after a class's saved change; the browser check presses a slot at 1024 and 390

- **Step 13** — built — commit 9a20a9b4f — The review's findings fixed (a split keeps the last date, location and capacity of the time it leaves; `recurring.split` refuses a first date before the split; closing the gym says the bookings it cancelled); tests for a split across the end of daylight saving, another client refused, and a weekly move undone on the real host; a phone's side panel keeps focus when it opens as another closes

- **Step 14** — built — commit 0c2ddde9b — A class type booked by staff only is no longer read by the public or by members, but for a member booked into it (the owner, 2026-12-22); `public.when` takes `{ field, is }` (ADR 0438 amended); tests in core and on the real host for a visitor, a member and a coach
