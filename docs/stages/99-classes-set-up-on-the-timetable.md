# Stage 99: Classes, set up on the timetable

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md),
[`docs/screen-patterns.md`](../screen-patterns.md), ADRs
[0500](../adr/0500-recurring-a-weekly-rule-in-local-time.md) (recurring, with its amendments),
[0504](../adr/0504-the-bookings-pack.md) (Bookings), [0620](../adr/0620-field-level-exceptions-in-recurring.md)
(field exceptions), [0626](../adr/0626-the-rostering-pack-and-bookings-additions.md) (the coach a
person's to change), [0911](../adr/0911-located-and-agree-and-the-located-zone-default.md) (located records), [1050](../adr/1050-a-record-is-made-by-hand-only-as-its-object-declares.md)
(made by hand), [1290](../adr/1290-class-programs-follow-the-timetable.md) (class programs follow
the timetable) and [1330](../adr/1330-the-timetable-is-changed-where-it-stands.md) (this stage's);
the skills `product-gym`, `write-extension` and `add-automations-tools-dashboards`; code:
`packs/bookings` (`index.ts`, `tools.ts`, `blocks/`), `packs/programs` (`classQueue`, `assign`),
`products/gym/product.ts`. The plan of the interviews that decided this is
[`.kim/plans/2026-12-16-classes-setup-rethink.md`](../../.kim/plans/2026-12-16-classes-setup-rethink.md).
The agreed screens are in `.kim/mockups/gym/classes-changes/` (drawn from the shared parts:
`apps/screens/waiting/bookings/timetable-edit.tsx` and `class-page.tsx`).

Status: **spec agreed (2026-12-16)**. The decisions below are the owner's answers in the weekly
class form interview and the classes rethink of 2026-12-16; he agreed the screens the same day.
What this spec decides itself is listed under "Decided by this spec, open to override".

**Steps 6 to 8 are on hold (2026-12-16).** Walking the job "set up a class with its times and
program" through the agreed screens found that the Add a class sheet gives every ticked day the
same session, and that the program is not part of adding a class. Those screens are redrawn and
tried by the owner before they are built, and `classAdd` takes its session input from the result.
Steps 1 to 5 go ahead otherwise.

## Goal

The owner sets up and changes classes where he sees them: on the timetable. Today setting up one
class takes five places (two settings tabs, Weekly classes, Programs, Weekly classes again), the
timetable can't add or change a class, the Classes list's one button is "Add a one-off class", and
screens read "Series". After this stage a class is added from the day it runs on, changed from its
own menu (this class, or every week), and everything about "Bodyweight" (when it runs, its program)
is on one page.

## What exists today (from the code, 2026-12-16)

- `bookings.series` declares `recurring` (ADR 0500): weekdays, time, length, first and last date,
  zone; it copies title, class type, room, coach (`staffMember`) and places to each class it makes,
  57 days ahead. Its made-by-hand form is "New weekly class".
- `recurring.change { object, id, values, from, confirm }` already changes a series from a local
  date, refuses a change that moves or cancels classes with places taken unless confirmed with
  their count (risk `destructive`), and guards on what it read (ADR 0500, amended 2026-11-22).
  Nobody booked is told.
- A copied field changed on one class is a field exception; a time or state change detaches the
  class (ADR 0620). The class's `changed` flag shows it.
- Closures stop a series making classes and cancel those already made.
- `bookings.room` belongs to Bookings and to a Location (stage 64). Equipment's item has its own
  Location pick (the gym's upgrade `equipment:location-from-place`).
- The staff timetable block (`bookings/timetable`) shows the week and the day, chips with "8/14",
  Book someone in, and a class's sheet with Cancel class. It can't add or change a class.
- Programs: `programs.classQueue` and `assign` hold a class type's queue of programs;
  `programs.sessionNumber` on `bookings.series` says which session each weekly class runs (ADR
  1290). No screen shows the queue or picks the session (#911).
- The gym's Classes slice: Timetable (with a "Class list" tab), Bookings, Appointments, Weekly
  classes (`list: bookings.series`), Equipment; Class settings holds class types, rooms, coaches,
  closures, services and the booking-rule numbers.

## Decided by the owner (2026-12-16)

The weekly class form:

1. **The coach comes off the weekly class.** A class gets its coach three ways: picked on that
   class, a week view that fills every class (the timetable's Coaches view), or "Same as last
   week" for the whole week. Classes already made keep their coach.
2. **Where no coach is set,** the staff timetable shows "No coach", and Today lists the classes
   with no coach in the next 7 days. Members see nothing of it.
3. **"New class type"** sits at the foot of the class type pick; a name is enough.
4. **Every relation pick on a New form can add a record in place** (platform work).
5. **Area is a base record inside a Location.** Bookings' room becomes an area; Equipment's
   location moves onto Area. An area keeps a Capacity, as a guide.
6. **"Places" becomes "Class capacity".** Members read "4 spots left".
7. **Picking an area does not fill the class capacity.**

The classes rethink:

8. **Classes say "spots left"; events say "tickets left".**
9. **The timetable is changed in place:** Add class on each day, and a class's menu changes it. No
   Edit mode.
10. **"Bodyweight" is a class** on screens, and "Classes" in settings. "Class type" is written
    only where the two meet (the Add class sheet's pick).
11. **A weekly class that moves takes its bookings with it,** and the people booked are told.
12. **Bookings becomes a queue** (late cancels, no-shows, waitlists); **appointments go on the
    timetable's day,** with Book an appointment there.
13. **A paid workshop is an event** with tickets; the Add class sheet points there when a price is
    set.
14. **Coach gaps are filled on the timetable and on Team's roster,** with the same pick (a class is
    a shift).
15. **Owner and admin may change the timetable;** a coach sees none of it.
16. **He agreed the screens:** the timetable with Bookings and Coaches views, a class's menu, the
    Add a class sheet (every week and one-off), and a class's own page at 1280 and 390.

## The design in one page

**The timetable** keeps its agreed frame (Week and Day, bands, chips, Book someone in) and gains,
for owner and admin:

- **Add class** at the foot of each day (a menu item on a phone). It opens the Add a class sheet
  with that day ticked.
- **Bookings | Coaches.** Bookings shows each chip's "8 of 14"; Coaches shows its coach, or "No
  coach" as the attention note. Pressing a chip in Coaches picks its coach. "Same as last week"
  fills the week.
- **A class's menu:** Open class, Book someone in, Change this class, Change every week, Open
  (the class's page), Cancel this class, End this weekly class.
- **Closed days** as a block with the reason; cancelled classes stay, marked "Cancelled".
- **Empty:** "No classes yet" with Add class; with classes but none this week, "No classes this
  week".

**The Add a class sheet:** Class type (New class type at the foot), Every week or One-off, the
days (or one date), Starts and Length, Area (New area at the foot), Class capacity, From, and
Session when the class's program has more than one a week. The day pressed is ticked; time,
length, area and capacity default to the class's last weekly class. No coach. After saving, a
toast names what was added, with Undo.

**A class's page** ("Bodyweight", the class type's record page), opened from a class's menu and
from Class settings → Classes:

- **When it runs:** its weekly classes as rows (days, time, length, area, capacity), each opening
  the sheet, and Add a time.
- **Program:** the queue (ADR 1290): the program running and its week, the next and its start,
  Add a program. Drawn by Programs.
- **Booking rules:** the gym's, in Class settings, and not on this page (the owner, 2026-12-16). A
  class with a rule of its own shows that rule only, beside the gym's ("Booking opens 30 days
  before. The gym's is 7."). It is given one in Class settings, where the gym's rules list the
  classes that differ. That list needs a frame.
- **Pay:** not on this page. The app holds no pay rates; the set-up and pack-down minutes
  that count towards pay are the class type's, and are set in Class settings.

**This class or every week.** Change this class touches one date (an exception, ADR 0620). Change
every week changes the weekly class from a date, next Monday by default. Each says what will
happen before saving when people are booked: "9 people are booked into 3 classes that move. They
are told the new time." End this weekly class and closing dates say the same.

## Out of scope

- The rest of the menu's bridge tables (Memberships and Passes, Shop's Stock, Events' Tickets,
  Online's Students, Forms' Answers, Equipment's Faults, Team's Patterns): each a GitHub issue,
  swept by the rule of step 1.
- An Edit mode, or drawing next term's timetable ahead of time (decision 9).
- A head coach changing the timetable (decision 15).
- A weekly class whose session differs by weekday as one series (see "Decided by this spec").

## The data model

- **`core_area`** (base, a migration in `packages/db`): name, location (required), capacity (a
  guide), active. Located (ADR 0911) through its location. `bookings.room` is carried into areas
  (each room's name, location and capacity; its id kept as the area's) and its relations
  (`series.room`, `class.room`, appointments) point at `area`; the old field names stay readable
  through `renamedFrom`. Equipment's item gets `area` (optional), its location then read through
  it; an item with a location and no area keeps it.
- **`bookings.series`:** `staffMember` leaves the series (decision 1). Classes already made keep
  theirs; the series' value is dropped from `copy`. `places` is labelled "Class capacity" (its
  key kept). The made-by-hand form goes; the sheet replaces it.
- **`bookings.class`:** `places` is labelled "Class capacity". Its coach stays, set per class.
- **Notices:** a class moved by a weekly class's change, or cancelled by its end or a closure,
  sends each live booking's person a message (Bookings' routine mail), saying the old and new time.

## The operations

Each with zod schemas, a description, a permission (`bookings.timetable.change`, held by owner and
admin), a risk class, and audience `staff`. Each of the last four answers a dry run first: the
classes and live bookings it touches.

- `bookings.classAdd { classType | newClassType, repeats: weekly | once, weekdays?, date?, time,
  length, area | newArea, capacity, from?, session? }`: makes the series (weekly) or the class
  (once), and the new class type or area in the same call. `session` is passed to Programs when
  installed. Risk `write`.
- `bookings.weeklyChange { series, values, from, confirm? }`: through `recurring.change`; the
  people booked into classes that move are told. Risk `destructive` when bookings move.
- `bookings.weeklyEnd { series, lastDate, confirm? }`: sets the last date; classes after it are
  cancelled by the gym ([ADR 0507](../adr/0507-what-the-bookings-review-needed-of-the-platform.md)). Risk `destructive`.
- `bookings.classChange { class, values, confirm? }`: one class's time, area, capacity or note.
  Risk `destructive` when bookings move.
- `bookings.close { from, until, reason, confirm? }`: makes a closure. Risk `destructive`.
- `bookings.coachSet { class, staffMember }` and `bookings.coachesCopy { weekOf }` ("Same as last
  week": each class this week with no coach takes the coach of the same weekly class last week).
  The coach stays a person's to change (ADR 0626).
- `bookings.noCoach { days: 7 }`: the classes with no coach, for Today's item.

## Steps

1. **The rule, before the fix.** U25's example is amended with this spec (the timetable is
   changed on the timetable by those allowed; booking rules stay in Settings). Add the check to
   `pnpm lint`: a `list:` in a product's menu is allowed only for an object whose role is set-up or library; the gym's
   entries that break it today are listed in the check as known, each with its issue, and a new one
   fails.
2. **Area.** `core_area`, the carry from rooms, the relations, Equipment's item on an area, "New
   area" in place; ADR 1330's part on Area; CONTEXT.md's Area entry.
3. **Adding in place.** Every relation pick on a made-by-hand New form offers "New <object>" at its
   foot, making the record from its name (or its form's required fields) without leaving.
4. **The coach and the class capacity.** The coach off the series; "Class capacity" and "spots
   left"; `coachSet`, `coachesCopy`, `noCoach`; Today's item.
5. **The operations** above, with their dry runs and the notices.
6. **The timetable.** Add class, the Add a class sheet, the class's menu, Bookings | Coaches,
   closed days, the empty states, the phone (as the agreed mockups draw).
7. **A class's page.** The class type's record page with When it runs and any booking rule of its own; Programs'
   Program panel on it (the queue, Add a program) and the Session pick on the sheet, closing #911.
8. **The product.** `weeklyClasses` removed (`bookings.series` in `leaves`); the Class list tab
   gone; Class settings' "Class types" becomes "Classes" opening the class's page, rooms become
   areas; `words` so no screen reads "Series"; the `product-gym` skill and the docs site in the same
   PR; the e2e journey "the owner adds a weekly class on the timetable, gives it a program and a
   coach".
9. **Bookings as a queue, appointments on the day.** The Bookings place becomes the queue of late
   cancels, no-shows and waitlists; appointments show on the timetable's day with Book an
   appointment. Needs agreed frames first.
10. **Coach gaps on the roster.** Team's roster shows classes as shifts and picks a coach the same
    way. Needs agreed frames first.

## Acceptance criteria

1. Step 1: U25 amended; `pnpm lint` fails a new `list:` of a non-set-up object and passes today's
   listed ones.
2. Step 2: a migration test carries rooms to areas with their ids, classes and series still pointing
   at them; Equipment's items read their location through an area; tests in workerd.
3. Step 3: on each made-by-hand New form a relation pick adds a record in place; an e2e step makes a
   class type from the Add a class sheet.
4. Step 4: a new weekly class makes classes with no coach; the staff timetable shows "No coach";
   members' screens show nothing of it; Today lists classes with no coach in the next 7 days;
   "Same as last week" fills only empty coaches.
5. Step 5: each operation's dry run names the classes and bookings it touches; a confirmed move
   moves the bookings and sends each person one message; a stale confirm fails (`recurring_stale`).
6. Steps 6 and 7: the built screens match the agreed mockups at 1280 and 390 (U-rules named in the
   PR); a coach signed in sees no Add class, no Coaches switch and no change items.
7. Step 8: no gym screen reads "Series" or "Weekly classes" as a place; the gym's menu passes step
   1's check except its listed known entries; `cos ext check` and `cos ext test` pass for Bookings
   and Programs; `pnpm lint`, `pnpm typecheck`, `pnpm test`; the e2e journey passes.

## Decided by this spec, open to override

- **A class whose session differs by weekday is one series per weekday** made by `classAdd`, shown
  as one row on the class's page when the rest is the same. A session per weekday on one series is
  a schema change left for later.
- **The permission** is one, `bookings.timetable.change`, not one per operation.
- **Change every week defaults to next Monday.**
- **Closures** keep their list in Class settings, as their record; they are made from the
  timetable's menu.

## Dependencies

- Stage 93 step 20 (built): the queue and the session number.
- Stage 64 (built): locations.
- Steps 9 and 10 need frames agreed by the owner.

## Status

Spec agreed (2026-12-16). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — not built — The rule: the `list:` check (U25 amended with this spec)
- **Step 2** — not built — Area
- **Step 3** — not built — Adding a record in place from a relation pick
- **Step 4** — not built — needs: step 2 — The coach off the weekly class, Class capacity, No coach, Today's item
- **Step 5** — not built — needs: step 4 — The timetable's operations, dry runs and notices
- **Step 6** — not built — needs: step 3, step 5, the job redrawn and tried by the owner — The timetable changed in place
- **Step 7** — not built — needs: step 6, the job redrawn and tried by the owner — A class's page, with its program
- **Step 8** — not built — needs: step 1, step 7, the job redrawn and tried by the owner — The gym product's Classes slice
- **Step 9** — not built — needs: step 8, frames agreed — Bookings as a queue, appointments on the day
- **Step 10** — not built — needs: step 4, frames agreed — Coach gaps on the roster

## Questions for the owner

None open.
