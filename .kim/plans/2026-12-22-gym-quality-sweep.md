# Gym quality sweep, 21–22 Dec 2026 (Job 12)

Accessibility, speed and phone layout across the Gym app: the owner's places and the coach's menu
in the staff app, and the members' blocks (bookings, memberships, My account, training, courses).
Out of scope and not looked at: weekly class setup (streams, plan view, calendar view, class
panel), the class program builder, the Programs pack's staff screens, review mode.

Branch `timoconnellaus/overnight-quality-sweep`, from `b9d2baef5`. Local dev server, the demo gym
(3011 records), signed in as the owner; members' blocks signed in as the demo member Amara Thorne
by an emailed code (fake outbox).

## How it was checked

- **axe** (wcag2a, 2aa, 21a, 21aa, 22aa) through Playwright on every screen. Staff screens (54
  routes from `places.mine` and the coach's menu) at 1280, 390 and 360, light and dark. Members'
  blocks (15) at 1280, 390 and 360, light and dark.
- **Layout probe** at each of those: sideways scroll, text cut off by its box, text past the right
  edge, targets under 24 px without 24 px spacing (WCAG 2.5.8). Screenshots looked at by eye at 360.
- **Keyboard:** 70 Tabs per screen at 1280 and 390 (staff and members): every stop named, visible,
  with a focus ring that differs from its unfocused look. Each list's add dialog opened by Enter:
  focus moves in, 25 Tabs stay in, Escape closes, focus returns to the button.
- **Keyboard up:** each add dialog at 390 with a field focused and the window cut to 480 high.
- **Speed:** API requests and bytes on load, by operation, 1280 light, before and after.

## Faults

| Screen | Kind | Width | What was wrong | Outcome |
| --- | --- | --- | --- | --- |
| Every staff screen (Ask AI) | name | all | Ask AI's name left out the ⌘J it shows | Fixed `2863fdd01` |
| Checklist history | name, state | all | An open day's button still said Open; no expanded state | Fixed `10cbba50f` |
| Read status | name | all | "Who has read it" was named without its shown words | Fixed `31b495425` |
| Page header (every list) | phone layout | 360, 390 | Long titles broke inside a word (PEOPL / E, Shipments one letter a line) | Fixed `8b8f7d581`, in `packages/ui` |
| Class list (Today) | phone layout | 360, 390 | A class's button ran off the screen, its booked count out of view | Fixed `357457e79` |
| Equipment faults | words | all | An untitled fault read "Floor matsfault" | Fixed `28041ec60` |
| Jobs visits (not the gym's) | words | all | An untitled visit read "Smith kitchenvisit" | Fixed `4a59da030` |
| Lists with relation columns, pickers | speed | all | One `record.get` per row for each related title | Fixed `9d0695f34` |
| Saved views with one condition | speed | all | The filter was written back as a group of one, so the list was read twice | Fixed `85b4adf30` |
| Every list | name | all | Each row's checkbox was "Select row" | Fixed `81c84bc29` |
| Every dialog, sheet, alert dialog | focus | all | On close focus went to the page, not the button that opened it (2.4.3) | Fixed `892fa625e`, in `packages/ui` |
| My bookings (member) | name | all | "Cancel booking" was named "Cancel Handstands" | Fixed `6a1f94cc9` |
| Session history (member) | words, phone layout | all; 360 | Dates read 2026-12-12; rows ran past the right edge | Fixed `28e6d930d` |
| My account (member): My bookings and Timetable sections | layout | 1280 | Each section mounts a whole-page view with its page padding (`md:px-40`, by window width) and its own page title; in the 736 px column that leaves 416 px, so times wrap a word a line, text overlaps and "Cancel booking" is cut off; the section title shows twice | Left: generated views (`design/tools/gen.mjs --page`). Decision for Tim below |
| Timetable (member), also in My account | nested control | all | Each row is a button holding the Book / Cancel button (axe nested-interactive, 13) | Left: the row pattern is agreed. I would make the class's title the button that opens it and drop the row's role |
| Timetable rows, roster and pattern shift buttons, procedure and to-read rows, Today's slice link | name | all | The `aria-label` ("Open Kettlebell Conditioning") is not the row's text (axe label-content-name-mismatch) | Left: the label starts with words the row shows, which 2.5.3 allows; Today's is generated. I would drop the `aria-label` so the row's own text names it |
| Team home | list markup | all | TileRow's `<ul>` holds the tiles with no `<li>` (also away and time views) | Left: generated from `trade.figcraft`. I would have the generator wrap a list slot's instances in `li` |
| Team home | phone layout | 390, 360 | "Hours last week" is cut by the tile's fixed height | Left: generated view |
| Checklist history, Today's checklists | headings | all | The h1 and the first h2 say the same thing (U52) | Left: page pattern |
| Shipments, Stock, Team home | words | all | The page title differs from the tab that opened it ("To send" opens Shipments) | Left: words are the product's; worth a pass |
| My calendar | words | all | Explainer text on the screen | Left: words change |
| Checklist history | phone layout | 390, 360 | A table on a phone (U53 wants a block of text per row) | Left: needs a phone design |
| Saved views | state | all | "(edited)" shows on any saved view with a filter: it compares with the object's defaults, not the saved view | Left: behaviour change. Decision for Tim below |
| First list page of a session | speed | all | `schema.objects` is 720 KB of the ~900 KB a list page loads | Left: larger change (ask only for the page's objects) |
| Dev server | tooling | n/a | After a pack file hot-reloads, every request 500s: "The runner is started once" | Left: dev only; restart the server |

Nothing else found: no contrast faults in light or dark, no sideways page scroll, no targets
under 24 px, no tab stop hidden or without a focus ring, every add dialog holds focus and fits
with the keyboard up at 390.

## Speed (API requests on load, 1280 light, dev server)

| Screen | Before | After |
| --- | --- | --- |
| Bookings | 50 | 20 |
| Memberships | 45 | 19 |
| Passes | 37 | 18 |
| Students (enrolments) | 31 | 18 |
| Shipments (To send) | 31 | 20 |
| Stock | 28 | 20 |
| Tickets | 27 | 19 |
| Appointments | 23 | 19 |
| Equipment faults | 19 | 17 |
| Courses, Help pages, Procedures | 18 | 17 |

The other 41 staff screens are unchanged (11 to 21 requests). Bytes barely change (Bookings 985 to
981 KB): ~720 KB of every list page is `schema.objects`. Members' blocks make 4 to 8 requests (My
account 23), none per row. Pack screens call each operation twice in dev only (React StrictMode).
Bundle weight not measured: the dev server serves unbundled modules.

## Tests

Added or extended, each run alone through `/Users/tim/.cos/heavy`:

- `apps/app/test/title-batcher.test.ts`: 3 passed. `apps/app/test/filter-builder.test.ts`: 20 passed.
- `packs/equipment/test/equipment.test.ts`: 32 passed. `packs/bookings/test/blocks/my-bookings.test.ts`: 1 passed.
- `products` (snapshot updated for the equipment suffix): 95 passed.
- e2e, own server on port 5292: `people.spec.ts` desktop 5 passed, 1 skipped; phone 3 passed.
  `checklists-today.spec.ts` 1 passed. `knowledge.spec.ts` 3 passed. `modern-ui.spec.ts` 7 passed,
  1 skipped. `programs.spec.ts:524` (the member's history) passed.
- `bookings.spec.ts`: 9 passed on this branch (port 5305, fresh e2e database). The first run's 9
  failures were my local set-up, not the code: I had run `dev-setup` with `COS_DEV_PACKS` set to the
  gym's packs (for the sweep's dev server), which makes Bookings and Memberships release packs, not
  the org extensions the spec installs its fixture pass against. The base `b9d2baef5` failed the
  same way under that set-up (port 5302) and passed 9 of 9 once `dev-setup` ran plain (port 5304).

Second round, after `dev-setup` ran plain, each on a fresh port and its own e2e database:

- The shared Dialog, AlertDialog and Sheet change (`892fa625e`): `memberships.spec.ts` 6 passed,
  `my-account.spec.ts` 6 passed, `assistant-dock.spec.ts` (the assistant is a Sheet; one test checks
  Cmd-J gives focus back) desktop 9 passed and phone 1 passed, `people.spec.ts` phone 3 passed.
- `blocks/test/return-focus.dom.test.tsx` (happy-dom), 7 passed: a dialog, a sheet and an alert
  dialog opened from state give focus back to the button; a caller's own `onCloseAutoFocus` is
  called and may send focus elsewhere; one that does not prevent it still gets focus back; a dialog
  open from its first render with nothing focused opens and closes without throwing and focuses
  nothing; an opener that has left the page is not focused. With the hook's focus call removed,
  the 4 return tests fail.
- `packs/jobs/test/jobs.test.ts` 32 passed, `products` `s89-4.test.ts` 12 passed and
  `expanded-objects.test.ts` 1 passed (snapshot updated).

Checks:

- `pnpm turbo run typecheck` for app, ui, blocks, bookings, programs, equipment, dailychecks and
  knowledge: passed, except the runner's, which fails only while `apps/runner/.dev.vars` exists
  (the known local quirk); with it moved aside the runner passed.
- `pnpm lint`: passed (209 checks).
- `pnpm cos ext check` for bookings, programs, knowledge, dailychecks, equipment and jobs: ok.
- Not run: `pnpm cos ext test` for the packs (a whole pack's suite; tonight's rule is one test file
  at a time), and the full `pnpm test`.

## Not reached

- The member's check-in code block (`bookings-check-in-code`): it needs the client app's QR
  component, which the dev `/blocks` page does not give it.
- Member sheets and dialogs (cancel a booking, cancel a membership) were not opened by keyboard.
- Native (phone app) blocks.

## Decisions for Tim

1. **My account's sections.** My bookings and Timetable are drawn from whole-page views, so on a
   computer they sit in a 416 px strip with their own page title under the section's. I recommend
   the generator lay a `--page` view out by the width of the slot it is in (container queries, not
   the window), and My account hide the view's own page title. That touches the generator and the
   agreed frames, so it is yours to agree.
2. **"(edited)" on saved views.** I recommend it means "differs from the saved view", not "differs
   from the object's defaults".
3. **Lists made from design (Team home tiles).** I recommend the generator wraps a list slot's
   items in `li`.
4. **`schema.objects` size.** I recommend a page asks only for the objects it shows; worth a stage
   of its own.
5. **Row buttons named "Open X".** I recommend dropping the `aria-label` so the row's own text
   names it, as long as that text starts with the class or record name.
