# Stage 96: The screens, from the designs

**Note, 2026-12-23:** a record of its time. The design files, the generator and the frames check are
gone, and the views it wrote are hand-owned code
([ADR 1830](../adr/1830-figcraft-is-retired-and-every-view-is-hand-owned.md)). A screen is built from
the mock-up the owner agreed (ADR 1770).

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[ADR 1220](../adr/1220-screens-generated-from-their-frames.md) (this stage's decision),
[ADR 1210](../adr/1210-design-and-code-kept-in-step-by-three-checks.md) and stage
[95](95-the-shared-parts-from-the-design-library.md) (the parts, the generator and the three checks
this stage builds on), [ADR 1120](../adr/1120-declared-screen-patterns-and-bindings.md) (patterns
and bindings); [`design/README.md`](../../design/README.md) (how the files are laid out, what a
part's layers mean), `design/apps/trade/` and `design/apps/gym/` (`README.md`, `OPTIONS.md`,
`GUESSES.md`, `story.md`); [`docs/screen-standards.md`](../screen-standards.md),
[`docs/screen-patterns.md`](../screen-patterns.md) and [`docs/ui-rules.md`](../ui-rules.md);
[`apps/screens/README.md`](../../apps/screens/README.md) and
[`apps/docs/README.md`](../../apps/docs/README.md) (pictures and docs); stage 94's spec on
`stage/words-checked-by-jev` (`docs/stages/94-words-checked-by-jev.md`: the words files this
stage waits for). The inventory is [`assets/96/screens.md`](assets/96/screens.md).

Status: **spec agreed (2026-12-10)**. The owner asked for every designed screen to be built
(2026-12-09); he trusts the recommended option wherever the designs drew options. What this spec
decides beyond that is listed under "Decided by this spec, open to override", and what it could not
decide alone is under "Questions for the owner", each with the default the build takes.

## Goal

Every chosen frame in the two product files is a state of a code screen that draws it: generated
from the frame by `design/tools/gen.mjs` in the house style, wired to the operations that exist
(UI calls operations, never D1), and checked against the frame's picture at 5% or less. A screen
whose operations do not exist yet is generated with fixture data into `apps/screens/waiting/` and
waits for its pack's stage, named. No platform operation is built here.

## What exists today (`stage/ui-parts` at 3ebdd81f2, 2026-12-10)

- **The designs.** `design/apps/trade.figcraft` (Tradies: the office's staff app at 1280 and 390,
  the crew's and storeperson's phone app at 390) and `design/apps/gym.figcraft` (Gym: staff,
  the member's phone app and website, the tablet at the door, programs). `gen.mjs --faults` lists
  718 screen frames; 593 are chosen designs (Tradies 362, Gym 231), drawing 49 code
  screens. The other 125 are covers, part holders, the gym's two-brand theme proof and options not
  picked (the inventory lists them).
- **The generator** (stage 95 step 2, with 9a's semantics) writes a part or a screen in the house
  style: word keys through `t()`, `{field}` layers as data, money and dates through the display
  helpers, a sheet, dialog or toast drawn over a screen as that part given open, landmarks and
  headings, a caller's `link` component for router links, a block's base-layer imports. With
  `--literal` a text layer not named by a key is written as its words, marked `TODO-words`.
- **What the generator cannot do for a screen yet.** A list's rows are written as the frame's
  sample rows, one element each (the work orders queue is twelve `WorkRow`s with their words), so
  nothing maps rows from data; a frame is generated with its shell (`SliceShell` with the trade
  shell's slots as props), where the app draws its own frame; and its proof (`design/tools/gen/
  proof.mjs`) compares one screen, by hand-listed target.
- **Faults.** With `--literal`, 95 of the chosen frames are refused, for word-mismatch 183, unlinked-instance 8, drawing 19, link-incomplete 10, absolute-position 7, raw-value 2. Without it,
  438 are refused: their record data (names, titles, addresses) is in layers not yet named `{field}`.
- **Code today.** 16 of the 49 code screens have a screen today that the generated one
  replaces (214 frames): the roster (`rostering-week`), time off (`rostering-away`), the class
  list and the desk (`bookings-class-list`, `bookings-desk`), the member's timetable and bookings
  (`bookings-timetable`, `bookings-native-timetable`), memberships (`memberships-mine`,
  `memberships-native-mine`, `memberships-staff-holdings`, `/subscriptions`), training
  (`programs-native-*`, `programs-coach-client`), the builder and the bank (`programs-builder`,
  `programs-bank`), Today (`apps/app/src/routes/_app/index.tsx`), and two generic screens the
  design replaces: the list of classes (`/x/bookings.class`) and an organisation's page. The Jobs
  pack has no screen (stage 39 step 7), and there is no Stock pack (stage 78 step 14).
- **The frame.** The designs draw every staff screen inside the slice shell (`SliceShell`, stage 95
  step 4) and every phone screen inside its app's shell (`Trade app`, `Gym member app`). The app
  still draws its own frame: the slices are stage 86 step 1's, not built.
- **Words.** Stage 94 (words files) is specced, not built; its step 1 needs stage 86 step 1.
- **The branch.** `stage/ui-parts` is behind `origin/main` (stage 93's spec, the Signage pack, the
  Bookings pack's `screenClasses`); the stage merges it first (step 1).

## Decided by the owner

1. **Every designed screen is built** (2026-12-09): this stage takes all of them, and a screen whose
   operations do not exist is generated and waits, so nothing drawn is left out.
2. **The recommended option is the design** wherever options were drawn (`design/README.md`, each
   product's `OPTIONS.md`): Tradies' picks are marked "(picked)" (2026-12-08); the gym's are "drawn".

## Decided by this spec, open to override

- **A frame is a state of a code screen,** not a screen of its own: its main state, a sheet open, a
  refusal, an undo, an empty list, a dark frame, a phone frame and the 320 and 430 frames are one
  block drawn in that state. The inventory groups the 593 frames into 49 code screens.
- **The block is the frame's page, not its shell.** A staff screen is generated from the layer its
  shell's `page` slot holds and is drawn in the app's frame (`PageLayout`); a phone screen from what
  its app's shell holds for the tab. The shell is the app's (stage 86 step 1 for the slices, the
  client app for the phone), and the picture is compared on the page's box. When stage 86 step 1
  lands, its frame is checked against the shells' frames once, not per screen.
- **Record data is named in the design by the operation's field.** A text layer that shows data is
  named `{field}`, the key of the row the screen's operation returns (`{title}`, `{site.address}`),
  so a generated screen takes its data as props named as the operation names them. A build step
  names its own screens' data layers in the product file and records them in
  `design/apps/<product>/keys.json` (`keys.mjs --save`), and renames a layer for a
  `word-mismatch`; it changes nothing else in a design file, and never the library (stage 95's rule:
  the design agents change the library). A `.figcraft` file is a zip git cannot merge: on a
  conflict a step takes either side and runs `node design/tools/keys.mjs <file>` on the merged
  `keys.json`, which puts every step's names back.
- **A list's rows are one row mapped over data** (step 1, in the generator): the instances of one part
  in a slot or a list frame become a prop that takes an array of that part's props (as stage 95's
  `entry` does for a tab bar), the first instance drawn for each; the frame's own rows are the
  fixture. A group (`QueueGroup`) of such rows is a list of groups.
- **Generated regions and hand code.** The block's file holds the generated region (the view: props
  in, elements out) and, outside it, the hand-written export: the pack's hooks, the operations, the
  presses (`--press`), the open item, undo, the router's `link`. A region is never edited by hand:
  a wrong region is fixed in the design or the generator, then regenerated.
- **A screen that exists keeps its data and its tests.** Its markup is replaced by the generated
  view; its hooks, operation calls, permissions, test ids (through `props` on the Semantics line or
  the part's own props) and its unit and e2e tests stay. A test that read the old markup's words or
  structure is changed only where the design changed what the screen says, and the PR names each.
- **Where a screen goes.** A pack's staff screen is a block in its pack (`packs/<pack>/blocks/<pack>-<screen>`),
  declared in the pack's `screens` (stage 47) and placed in a product's menu; the gym's in
  `products/gym/product.ts`. The Tradies product is not in this repository (stage 92): its
  screens are the packs' (Jobs, Rostering), declared there, and the Tradies menu and slices are the
  private repository's. Today and the record page stay the app's (`apps/app`), drawing the
  generated parts.
- **A screen that waits** is generated into `apps/screens/waiting/<pack>/<screen>.tsx` with its
  fixture data beside it, typed by a local type that names the operation it waits for (no operation is
  added to a pack's types), and drawn by the frames check. The step's Status line lists it with the
  stage it waits on. When that stage builds the operations, it moves the file into its pack and wires
  it; that is the stage's work, not this one's.
- **Words: `--literal` until stage 94 lands.** Every region is generated with `--literal` and
  `--words` pointing at the pack's words module once it exists. Each generated file with a
  `TODO-words` mark is regenerated without `--literal` in step 13; `grep -rl TODO-words` is the
  list, and each step's Status line gives its count.
- **The frames check** (step 1, `design/tools/frames.mjs`): for each frame of a code screen, the
  block is drawn in `apps/screens` in that state (its fixture answers, the clicks that open a sheet
  or press undo, the width, the theme), photographed at 2x, and compared with the frame's page box
  exported by FigCraft, by the pictures check's measure (the difference over 24 of 255, worn down by
  one pixel, ImageMagick's `-morphology Erode Square:1`). A frame passes at 5% or less with the
  same size (2px allowed, as for parts). A frame a screen cannot draw the same way for a reason (the
  map's tiles, a live camera) is listed in `design/frames-checks.json` with why, as
  `parts-checks.json`'s `intended`. The frames' fixtures hold the product story's data
  (`story.md`) and are not the docs site's pictures: those stay the blocks' own previews, with
  neutral dummy data (the gym story names the first client, which the docs site never shows).
- **Drawings are written by hand from the generator's draft** and checked the same way: the day by
  van and the runs on the clock (a calendar that places visits by time), the map, the charts.
- **Each PR names each screen's kind** (`docs/screen-standards.md`) and the lines it meets or leaves
  out, and its pattern where one fits (`docs/screen-patterns.md`). A pattern's binding is stage 86
  step 11's; until then a queue is the generated view over the pack's read, and the step says so.
- **Dark and the brands.** A dark frame is the same block in the dark theme; a gym member frame is
  drawn in the member's brand, as its frame is.

## The inventory

[`assets/96/screens.md`](assets/96/screens.md) lists every frame: its file, section and id, its
product and pack, its code screen and kind, the screen that draws it today (route and file), the
operations it needs that exist and the ones that do not (with the stage that brings them), whether it
builds or waits, and its `gen.mjs --faults` counts with and without `--literal`. Step 1 makes it
reproducible (`design/tools/frames.mjs --inventory` writes the frame columns; the code columns are
the spec's and each step corrects its own).

| | Frames | Code screens |
| --- | --- | --- |
| Chosen | 593 | 49 |
| With a screen in code today | 214 | 16 |
| Builds (its operations exist) | 290 | 30 |
| Waits on another stage | 303 | 19 wholly |

What the waiting frames wait on, by stage: the Stock pack (stage 78 steps 14 and 16, stage 37 step
14) for every stock screen, office and phone; texts and mail on a job (stage 36 step 4, stage 39 steps
6 and 7, stage 56 step 3 for photos) for visits to arrange and the job report; the Invoicing pack and
sending (stage 35 steps 7 and 10) for the invoices; check-in at the door (stage 51 steps 4 and 6) for
the door and the tablet; stage 93 (goals, assessments, progressions, the picture, coverage, coaches,
photos) for a third of the programs frames and every progress photo; and two things no stage
specifies yet, runs and the map (Plan the day, the crew's My day), and three of the owner's choices
on memberships (below).

## Acceptance criteria

For each build step, on Node 24 (`/Users/tim/.nvm/versions/node/v24.21.0/bin/node`), heavy commands
through `/Users/tim/.cos/heavy`:

1. Every frame of the step's code screens that builds is drawn by its block and passes the frames
   check at 5% or less; every frame that waits is drawn from `apps/screens/waiting/` and passes the
   same check. The step's Status line gives the count of each and the worst percentage.
2. Every data and action on a built screen comes from an operation that exists (named in the
   block's `block.json` `operations`), called through the pack's hooks; no block reads D1, and no
   operation, tool, permission or migration is added.
3. A screen that existed draws the generated view; its hooks and tests are kept, and its unit tests
   pass.
4. `node design/tools/gen.mjs --check` (every region in step with its frame), `pnpm lint`,
   `pnpm typecheck`, and the generator's tests pass; `gen.mjs --faults --literal` reports no fault
   for the step's frames, except those listed in `design/frames-checks.json` with why.
5. The area's e2e specs pass, run alone (`pnpm --filter @composable-os/app exec playwright test
   <spec>`), and each new screen's user journey has one test (CONTRIBUTING.md, End-to-end tests):
   `rostering-blocks.spec.ts` (team), `bookings.spec.ts`, `today.spec.ts`, `memberships.spec.ts`,
   `programs.spec.ts` and `programs-native-session.spec.ts`, `jobs-acceptance.spec.ts` and a new
   jobs journey on the fixture product.
6. The docs are current: each changed or new block has its preview and picture
   (`pnpm --filter @composable-os/screens shoot`), the pack's `docs/overview.md` says what it
   draws, and `pnpm --filter @composable-os/docs generate` and `check` pass.
7. The PR names each screen's kind, the screen-standards lines met or left out, the UI rules applied,
   and the frames it links (AGENTS.md, Screens).

## Suggested build order

Step 1 comes first. Steps 2 to 12 need step 1 and not each other, so they run at once, each in its
own worktree from `stage/screens`, merged back locally. Step 13 waits for stage 94's words.

Files they share, and how: `design/apps/<product>/keys.json` and the `.figcraft` files (each step
names only its own sections' layers; a conflict is resolved with `keys.mjs`, above); a pack's
`index.ts` `screens` (steps 2 and 3 both add to Jobs': one entry each, kept in order);
`products/gym/product.ts` (one line a screen); `apps/screens/previews/data/<pack>.ts`;
`design/frames-checks.json` (one line a frame, sorted); the docs site's generated pages (regenerate,
never merge by hand).

### Step 1: the generator and the check for screens

- Merge `origin/main` into `stage/screens`.
- The generator: a screen's page as its root (`gen.mjs <file>#<frame> --page`: the layer its
  shell's `page` slot or its phone app's place holds); a list of one part's instances as an array
  prop (the first instance its row, the rest its sample); `{field}` layers as the props of the row
  they sit in; the frame's sample rows and data written as a fixture file beside the preview
  (`--fixture <file>`), which the step edits into the operation's output shape; one region per
  code screen, whose states come from props (`open`, `refused`, `undo`), not from one region a
  frame. Its tests cover each.
- The frames check, `design/tools/frames.mjs` (built from `gen/proof.mjs` and
  `parts-pictures.mjs`): each code screen's frames by id from `design/frames.json` (frame id,
  block or waiting file, state, width, theme), drawn and compared as above; `--numbers`; a failed
  frame's two pictures in `.scratch/frames/failed/`; `--inventory` rewrites the inventory's frame
  columns. Not in `pnpm lint` (it needs Vite, Playwright and FigCraft), as the parts' checks.
- `apps/screens/frames.html` and `apps/screens/waiting/`, with the harness that draws a block or a
  waiting screen in a state.
- Proved end to end on two code screens before the rest start: the roster (web, a screen that exists)
  and the member's Classes (phone).

### Step 2: Tradies: the Jobs office (work orders, properties, agencies, job reports, invoices, Home, settings)

109 frames (56 build, 53 wait); 11 code screens. Jobs pack blocks `jobs-work-orders` (Work orders and Customer jobs
as its tabs), `jobs-work-order`, `jobs-properties`, `jobs-agencies` (People, Agencies),
`jobs-home`, `jobs-settings`, declared in `packs/jobs/index.ts`. Waiting: Visits to arrange
and the job report (texts, mail and photos), the invoices and paid invoices (stage 35), and the
states that send something. The work order's agency number and spending limit are the trades
product's fields (Questions, 2).

### Step 3: Tradies: scheduling (the week, the day by van, booking and moving a visit, planning the day)

53 frames (40 build, 13 wait); 5 code screens. `jobs-schedule`: Week by person, Day by van (written by hand from
the draft: it places visits by time), Book a visit and Move a visit as its sheets, over
`record.list` on visits, `x.jobs.bookVisit`, `moveVisit`, `cancelVisit` (undo), `assignCrew` and
Rostering's week, away list and candidates. Who is told is drawn and not sent until stage 36 step
4. Waiting: Plan the day (runs, Questions 4).

### Step 4: Tradies: the team (Home, roster, time, time off)

53 frames (53 build, 0 wait); 4 code screens. Rostering's `rostering-week` (the roster; its markup replaced, its
`week.tsx`, `assign.tsx` and `parts.tsx` hooks and tests kept), `rostering-away` (time off),
and new `rostering-time` (timesheets) and `rostering-home` (Team home), over Rostering's tools that
stage 58 built. This takes the screens stage 58 step 6 names for time to approve and time off;
stage 58 step 6 keeps what the designs do not draw (My time, leave types and balances, Pay's
additions) (Questions, 5). Every frame builds.

### Step 5: Tradies: stock in the office

68 frames (0 build, 68 wait); 4 code screens, all waiting on the Stock pack (stage 78 step 14; stage 37 step 14):
Stock and the Stock Home, Transfers, Stocktakes, Stock settings, generated into
`apps/screens/waiting/stock/`.

### Step 6: Tradies: the crew and storeperson phone app

79 frames (0 build, 79 wait); 7 code screens, all waiting: My day on the map (runs and the map, Questions 4), and
the crew's and storeperson's stock screens (stage 78 steps 14 and 16). Generated as native screens
into `apps/screens/waiting/`, inside the `Trade app` part's place; the map is drawn by hand.

### Step 7: Gym: the staff timetable, a class and Today

18 frames (18 build, 0 wait); 4 code screens, all build. A new `bookings-staff-timetable` (the week and a day on a
phone) in place of the generic list in `products/gym/product.ts`; `bookings-class-list` and its
phone block (the class, check-in) with the book, move and cancel sheets; Today for the front desk,
a coach and the owner in `apps/app` (Today's items from packs are stage 60 step 4's: drawn from what
`today.get` returns now, and the step lists what is missing).

### Step 8: Gym: the member's bookings (phone app and website)

28 frames (28 build, 0 wait); 2 code screens, all build: `bookings-native-timetable` (Classes, a class, booking,
the waitlist, cancelling, Bookings) and `bookings-timetable` (the website's timetable and My
bookings), their markup replaced, their hooks and tests kept.

### Step 9: Gym: memberships, my code and the door (with the kiosk)

60 frames (26 build, 34 wait); 7 code screens. Memberships: a new `memberships-queue` (the people who need
something, grouped) beside the person's `memberships-staff-holdings`, and the member's
`memberships-native-mine` and `memberships-mine`, over the subscription operations. My code and
the PIN (`me.code`, `me.pin.set`, `me.pin.clear`) as new blocks in Bookings (phone and web).
Waiting: the door and the tablet (stage 51 steps 4 and 6), and the frames that need the owner's
memberships choices (Questions, 3).

### Step 10: Gym: training (the member's app, the coach, a class's session)

33 frames (33 build, 0 wait); 3 code screens, all build: the member's Training (`programs-native-today`,
`-session`, `-history`, `-progress`), a class's session (`programs-native-class-today`), and the
coach's client (`programs-coach-client` and its phone block), their markup replaced.

### Step 11: Gym: programs (the builder, the bank, publishing)

55 frames (36 build, 19 wait); the builder and the bank (`programs-builder`, `programs-bank`): Programs, a new program, the
builder's views (Sessions, Weeks, History), an item and its kinds that exist, publishing and
assigning, the assistant's draft, the phone's read-and-change frames. Waiting on stage 93: goals,
assessments and results, progressions, the picture, coverage, the intended balance, coaches, a
member's results and profile, the photo item, the assistant's check.

### Step 12: Gym: progress photos

37 frames (0 build, 37 wait), all waiting on stage 93 step 3a and stage 56 step 3: the member's and the coach's
photo screens, generated into `apps/screens/waiting/programs/`.

### Step 13: the words

When stage 94's words files are in (its steps 4c and 4d, for the gym's day and the team and trade):
every region marked `TODO-words` regenerated without `--literal`, the frames check run again, and
the count of `TODO-words` at zero outside `apps/screens/waiting/`.

## Dependencies

- Stage 95 (done) for the parts, the generator and the checks.
- The design agents on `design/figcraft` for a fault a step finds in the library or in a frame
  beyond naming (an unlinked instance, a raw value, a part drawn by position); a step lists it and
  carries on with its other frames.
- The stages each waiting frame names (the inventory). Stage 86 step 1 for the slices' frame, which
  this stage does not need. Stage 94 for step 13.

## Migrations and numbers

Block DD: no migrations; ADRs 1220 to 1229 (ADR 1220 written).

## Risks

- **Generating 593 frames as 49 screens hides a frame that is not a state.** A frame that cannot be
  drawn as a state of its screen (it shows another screen, or a layout the main one cannot become)
  is its own code screen; the step says so and changes the inventory.
- **Design drift.** The design agents keep editing the files. A step merges `design/figcraft`
  before its last run; `gen.mjs --check` and the frames check say which regions to write again.
- **Fixtures that bend the screen.** A fixture holds the frame's data in the operation's shape and
  nothing else; one shaped to pass the picture (a class, a style) is a finding.
- **The binary files.** Two steps saving one `.figcraft` conflict on every merge; `keys.json` is
  the record, and the file is rebuilt from it.
- **Hand code around a region growing into a second screen.** The hand-written export holds data,
  handlers and state only; markup in it is a finding, fixed in the design.

## Status

Spec agreed (2026-12-10). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — in progress — branch `stage/screens` — The generator and the check for screens
  (built locally, its PR the branch's one at the end). The frames check also checks structure
  (`design/tools/structure.mjs`: parts, icons, chosen states and words by layer path); the phone
  takes the product's theme (`blocks/native-base/brands.ts`, from design/tokens).
  `design/tools/gen.mjs`: `--page` (the frame's page, a product part around it unwrapped),
  `--states name=id,name@phone=id` (each a boolean prop; the phone frame is the width), `--fixture`
  (each frame's rows and data, written once); repeated rows are a map over a record list, nested as
  drawn, fields from `{field}` names (`gen/lists.mjs`). `design/tools/frames.mjs` draws each
  frame of `design/frames.json` on `apps/screens/frames.html` in its brand and theme (the library's
  modes, `design/tokens/tokens.css`) and measures it; `--numbers`, `--inventory`.
  `design/tools/fields.mjs` named 8,431 data layers `{field}` in the two files (design commit
  959dc2c61); refusals without `--literal` 438 to 283. Proof: the roster (`RosterWeekView`, desk,
  phone, dark, added; 6 frames, worst 1.0%) and the member's Classes (`ClassesView`; layout matches,
  listed in `frames-checks.json`: the phone's theme takes no brand). TODO-words: 15. Found: the
  measure passes a phone roster missing its + icon and the chosen day (thin marks wear away); the
  roster imports the Jobs pack's week parts (move them to the shared parts in step 4); the Button
  link draws no icon for `icon-touch`.

- **Step 2** — in progress — branch `stage/screens-2` — Tradies: the Jobs office (work orders, properties, agencies, job reports, invoices, Home, settings)
  Built: the work orders list, generated (`packs/jobs/blocks/jobs-work-orders`) and wired as Work orders
  (`WorkOrders`, the pack's `workOrders` screen gated by `jobSummary`) over the Jobs client's
  `record.list` reads (open jobs by stage, `workOrderGroups`). Its new-order and approval sheets do
  not open: no sheet takes what a user types until the trade product's fields exist. 74 of 94 jobs
  frames match (worst 46.3%, the job report). Waiting in `apps/screens/waiting/jobs`, each with its
  fixture, until the trade product's own fields exist (agency number and terms, spending limit,
  property manager, landlord, tenant, access notes; Questions, 2): the work order, property, new
  property, no properties, agencies, agency and Jobs settings views. Waiting until there is an
  operation: agency statement, approval email again, invoice over, invoices, job report and its
  email, no invoices, paid and unpaid invoices, tenant texted, the visits to arrange and their
  states, the work order from an email and over its limit. TODO-words: 1030. Code fixes:
  1c557f325 (structure check: a part's nested slots), 49b131460 (a Field's padding), 899ad023e (the
  chosen record tab), 39f2dd997 (the email in one layout), 67a78b1d3 (a pinned shade; a changed gap
  on an instance or a slot frame, which fixed the jobs phone sheets), `SheetContent`'s `size`,
  00382ea17 (a part that pins its theme: Paper stays light in the dark, so both dark invoice
  frames match), the job report email's phone frame back as 305356 (redrawn, not dropped) and the
  visits fixture following its view (the tenant line and the send button's name). Design faults
  sent: MessageDraft hides its actions by an override, not `hasActions` (the approval sheet on a
  phone) and its text sample has no line break, so the part drops the email's (the agency
  statement); Letterhead has no title, so the job report says Tax invoice; Report photos has one
  caption for both photos; Photo has no picture; the dark job report's Textarea is light; the
  agency statement's Dialog is resized to 680 with no size of its own; the email frame is 760 wide
  with desktop parts.

- **Step 3** — in progress — branch `stage/screens-3` — Tradies: scheduling.
  - Built:
    - The day by van (7117a9a91, b65636eba, bc86ddad2, fd668c5f4): a Jobs block `jobs-schedule`
      (`ScheduleDay`, generated `--page --phone 65955 --draw run` from #64881) on Rostering's
      week, its runs from the day's crew places (`runsOfDay`).
    - Book a visit and Move a visit (224ab301c): `BookVisit` and `MoveVisit`, generated
      `--page --unwrap --draw PageHeader,body --press OptionCard` from #72007 and #78124 with every
      state, on `x.jobs.bookVisit`, `moveVisit` and `cancelVisit` (undo); the day by van opens
      Move for a visit pressed.
    - The Jobs client adds the visit types, the booking windows and lengths, and `visitAt`.
  - Generator and check (441bd8575, 11454e99b, 6cec3e4c4, f432386ef):
    - `--draw` may name a part, the page a sheet opens over, marked `data-callers` and left out of
      the structure check.
    - Each Select a person chooses lists its own choices.
    - A sheet says onOpenChange once.
    - `option-card` is in the web base layer (8fe826748).
  - Deviations:
    - A run is a crew, not a van (no van in the data). Drives, breaks, windows and notes are not
      drawn, and "Plan tomorrow's runs" is disabled; 64881 and 65955 are in `frames-checks.json`.
    - Who is told (and the words told) waits for texts (stage 36 step 4): `names` is empty.
    - A crew card's line ("free from …") needs who is free at a time, which no operation answers
      yet.
    - A refusal is said in the sheet's description until the refused alert's layers are fields.
    - Book picks one crew member (the design's radios).
  - Frames: the 15 that draw OptionCards fail until the library's OptionCard radio takes its value
    and the designs group each set in a RadioGroup (sent to the coordinator; the blocks wrap one by
    hand); the rest pass.
  - Waits: The text did not send (#75941, `apps/screens/waiting/jobs/`). Off sick (79705, 80244, 80723) is the Visits
    to arrange page, which waits for texts; its Move sheet is Move's `crewSick` state.
  - Day by person (5dd2bfec0, the owner's decision): one column a person, a visit with several
    people in each of their columns; 64881 and 65955 are being redrawn so.
  - Generator (977e64571): keyed words some rows show and others do not are an optional row field.
  - Plan the day: generated with every state into `apps/screens/waiting/jobs/plan-day.tsx` (no
    operation plans runs yet); its day is drawn by hand by person (`DayDrawing`, `RunList`), 9 of
    12 frames match, 85520, 86558 and 213191 are in `frames-checks.json` (drawn by person).
    Waiting on equipment: a van's run, and the van in the day's head.
  - Week by person (after design/figcraft 9c90de6db): `ScheduleWeek` in `jobs-schedule`
    (`WeekByPersonView`, generated `--page --phone 66829 --press VisitChip,PersonBand` from #66282
    with open, choosing, sick and none), on Rostering's week: Monday to Friday, one row a person,
    each day's visits from `runsOfDay`; on a phone one day at a time. A visit pressed opens beside
    the week (its time, crew, length and kind, the job's customer; Move a visit and the work order
    from there); a visit with a time agreed is given its crew by pressing a person (assignCrew).
    5 of 11 frames match; the phone's title ("Week of 7 Dec") is other words than the desk's, and
    the open visit's chosen chip is drawn in another place. Waiting: removeCrew (no frame draws
    it), the client's phone (texting and calling) and the visit's history, someone off sick (the
    Move sheet's); with the fixer: "Booking a visit for Corner Bakehouse", the phone's chosen day
    and "Tenant" are fixed words. Generator: 840df7b0f (a link's hole naming a property no layer
    draws passes through, OptionCard's value), 61824311c (-11's 34a0c1ca2: a screen presses an
    instance by its part's name) and the commit naming this line (such a press is named for the
    part, so every row of a list takes the same).
  - e2e: `jobs-acceptance.spec.ts` passes. TODO-words: 162.

- **Step 4** — in progress — branch `stage/screens-4` — Tradies: the team (Home, roster, time, time off).
  Built (f7a89c86e, ba2918619, 598ea295c): Team home, a block `rostering-home` (`TeamHome` over
  me, week, timeWaiting, leavePending, awayList; the client gains `useTimeWaiting` and
  `useLeavePending`); Timesheets, a block `rostering-time` (`Timesheets` over timeWaiting, a
  row a person sorted into longer, shorter and as rostered); Time off's view (`TimeOffView`, main
  and added) beside `TimeOff`. Frames 220436, 220948, 226587, 227013, 236402, 236828, 240607,
  240985, 242757, 243183, 256186, 256588, 246797, 247199 pass (worst 1.0%). Team home is in the
  menu (c5e75c85d; its tiles' values the host's); Timesheets and Time off wait for theirs (41, 42). Generator:
  the week parts in packages/ui (`ui-week`), overlays kept open with `AtWidth`, a slot's lone row
  a list, a screen's presses and inputs named for their keys (0205356ac). Waiting on design fixes
  (sheets 50-53): the roster's leave, open and the person rows (RosterWeek keeps its markup), Time's open,
  approved and done, Time off's adding, open, approved (TimeOff keeps its markup) and its empty
  frames (EmptyState's action slot). TODO-words: 4 files (home-view, time-view, away-view,
  week-view). e2e: rostering-blocks.spec.ts passes.

- **Step 5** — in progress — branch `stage/screens-5` — Tradies: stock in the office.
  Generated into `apps/screens/waiting/stock` (the Stock pack is not the host's: stage 78 step 14),
  each with its desk and phone frames: Stock (`office-stock`, 93963), the Stock home
  (`office-stock-home`, 98915), Transfers (`office-transfers`, 101865), Stocktakes
  (`office-stocktakes`, 109861) and Stock settings (`office-stock-settings`, 221347). None is wired:
  the host's stock.get and stock.movements read one record of an object that declares stock, and
  there is no part object yet; Stock settings' places would be location.list and location.create,
  but the rest of that screen (minimums, load lists, stocktakes, parts on jobs) is the Stock pack's.
  26 of 58 frames match. Most of the rest fail because DataTableRow's link gives its cells as
  children, which the generated row does not draw (its cells are a prop; a link fix, sent). Left
  out, refused for keys that show two texts: 98213 and 98443 (no part matches), 104638 and 105146
  (a transfer not received yet), 112007-112904 (written off) and 113810 and 114273 (a stocktake not
  finished). TODO-words: 5 files. e2e: not run (no screen a user reaches).

- **Step 6** — in progress — branch `stage/screens-6` — Tradies: the crew and storeperson phone app.
  The coordinator changed My day from waiting to built (wired on myVisits, myJob and the marks).
  - Jobs client (03538aff1): the crew's hooks `useMyVisits`, `useMyJob`, `useMarkOnTheWay`,
    `useMarkOnSite`, `useMarkDone`, `useAddMaterial` (a part used, a line only), and `myDayOf`
    (today's open visits, the current one, those done).
  - My day: `MyDayView` (1551fb368), generated from 88827 with seven states into
    `jobs-native-parts`; 6 of 9 frames match. Not wired yet: the visit's facts and sentences are
    drawn as fixed words (design fixes 16 and 17), so wiring would show a crew the design's sample
    data. 89127 (dark), 89599 and 90023 fail on those. The late state (89443) waits on
    `trade.myDay.text.send`'s value. Waiting: the map, the run (a stage for runs) and texting the
    client.
  - My day wired, in part (the commit naming this line): `MyDayScreen` in the new
    `jobs-native-my-day` block (screen `myDay`) on myVisits and `myDayOf`: the date, today's count,
    the visit next (address, job, window); Start driving marks it on the way (markOnTheWay); on the
    way, the arrived state's Start visit marks it on site (markOnSite). No visits today is the empty
    state, every visit done is the done state. Generator (28781bfd2): `--optional` draws keyed words
    only when their first value is given, so "Back at the {depot} …" is left out until runs give it.
    Left out: the spending limit (the crew sees no prices); the Tenant and Work order facts (with the
    trade fields). Waiting: runs (the time back at the depot, the stops, the day done's driving and
    on-site totals, the pulled-up run); when they arrived is not kept (the visit's start stands in).
    No silent buttons: `--optional startPress` draws Start driving / Start visit only when given,
    so a visit on site has no button until Finish visit lands; the run's handle is disabled.
    8 of 9 frames match (89127, dark, is drawn differently);
    the fixer: Finish visit (markDone) on a visit on site, the late state's two texts. Owner
    question: the client's name and phone are not in the crew's reach (myVisits has neither), so the
    text on the way is not drawn; visibility is not widened. Answered 2026-12-10: the crew see the
    client's name and phone for their own visits (ADR 0755 and 0756 amended: a reach's `contacts`,
    `record.contacts`); `myVisits` gives each visit's `client` (the tenant, else the customer)
    and My day fills the Tenant fact with it. The text on the way still waits on texting.
  - Stock (a6bccbfec, 18c542bb4): 14 screens in `apps/screens/waiting/stock` (van stock, parts used,
    adding a part, transfers, receiving one, a new one, a sent one, asking the Warehouse, a load list,
    the Warehouse's stock, deliveries, receiving one, stocktakes, counting), waiting on stage 78 steps
    14 and 16; the rest wait on design fixes: the Sheet link, NoticeBar and SearchField have no
    properties for their words, a Field's `{docketNumber}`; 119974 is left out
    (`trade.usePart.number.inVan` shows two texts); 124944, 125379 and 126773 are refused (keyed
    sentences without values).
  - Native links (gen test): Native / Stepper takes its caption. Native / Sheet stays the library's
    SheetPanel link, so an open sheet is drawn under the screen with no scrim (10 frames; a design
    fix). Generator: -8's 183a19a9c (a hole named by its prop inside a switched piece).
  - e2e: `jobs-crew-day.spec.ts` (new: a crew account sees today's visit and marks it on the way,
    on site and done, on the operations the app calls) passes. The native app has no e2e harness:
    its views are covered by the frames check and typecheck. TODO-words: 15 files.

- **Step 7** — in progress — branch `stage/screens-7` — Gym: the staff timetable, a class and Today.
  Built (e3a9ca43f, 33ca20cf7, then the owner's view): Today's classes, a Bookings block
  `bookings-today` (screen `today`, in no menu; Today lists it first), generated from the Today
  frame's body (`--unwrap`; coach and owner states) and wired to `x.bookings.day`, drawn for whose
  Today it is (ScreenView's `viewer`, from the signed-in account): the owner's still to run today,
  the desk's still to run and done. Frames 17758, 18247, 18664 pass (0.0%). Waiting: a coach's own
  classes (today, tomorrow; the host does not say which are a coach's, so a coach sees the desk's),
  the owner's week of full or nearly empty classes (which are nearly empty is the host's to say),
  check-in times and who came on a row. Generator: `--unwrap`, a product part around an overlay
  opens it, unused display helpers dropped, a text samples only its nearest part's prop; the
  frames check takes a frame's `box` and walks an instance page's layers. Design fixes 1-4 landed; the staff timetable (10150 and its 8 states, 16940 its
  phone class) and the coach's class list (16631) wait on two more: the gym's week timetable
  part built from the library's week parts, and the check-in rows' checkbox in the action slot.
  Built (dd93428ad, a3047a4c2, merged -8 and design/figcraft-gym through e0e9faa48): a staff
  screen is given `links` (`ScreenLinks`, ADR 0660 amended): its pack's screens, a record's page.
  The class list (`bookings-class-list`) is generated from 16940 with the check-in 16631 as a
  state (`ClassListView`), wired to `x.bookings.roster` and the tick (a checkbox per name, on the
  class's own day); its back goes to the timetable, "Book someone in" to the desk. Frames 16940,
  16631 pass (worst 2.5%). `bookings.spec.ts` 8 of 8, `agreement-acceptances.spec.ts` 5 of 5.
  Not designed yet (kept the old way): choosing one of today's classes from the menu, the host's
  answer after a tick, the health note, and cancelling a class on the phone (button disabled).
  Built (ea9182e8b, 162dbe03e, 998b0022f, 80a3d3936; generator a7e6701e8: a clock reads its
  zone, e6e5e4f8a: a whole weekday is long; sdk a3b572ce6: `formatDay` without its month): the
  staff timetable, a Bookings block `bookings-staff-timetable` (screen `timetable`, the gym's and
  the fixture's "Timetable"), generated from 10150 with its phone day 16465 and the empty week
  (`--page --unwrap --press VisitChip`), wired to `x.bookings.day` for each day of the week, each
  chip's time in its class's zone; a chip opens its class list. `bookings-parts/week-timetable.tsx`
  is gone (29249 deleted). Frames 10150, 16465, 17536, 19153, 195268, 195723 pass; bookings
  frames 25411 and 27906 pass on fixtures that say why the gym cancelled. `bookings.spec.ts` 8 of
  8 (on 4f367a8eb: the local Programs extension carries exercise-options.ts).
  Built (gym through 85573ab36, stage/screens-gen b01ed6796 merged; 20de63a64, 5a30db3a2,
  9a86cd492, a39b15bd5): the class sheets of 10150 as states (--states open, freed, cancelLate,
  cancelInTime, cancelClass, bookFull, move; --press VisitChip,WorkRow). On the desk a chip opens
  the class's sheet (`x.bookings.classList`); a booked name pressed offers Move (15580, `move`)
  or Cancel place (12948, `cancelFor`: the host says whether it is late); Book someone in on a
  class with a waitlist (14695: `findPeople` in the SearchSelect, `bookFor` with waitlist),
  else the desk; Cancel class (13816, `cancelClass`, a reason). A coach's chip opens the class
  list (screens are told their reader wherever shown: `viewerOf`). The check-in (16631) is Field
  rows, checked per person. Generator: pinnable widths (WorkRow `breakpoint`, `phone:`/`desk:`;
  207010's exemption removed), SearchSelect given whole, a Field's frame children, children merged
  across states in an order every state agrees with (d06df6f37). Links: AlertDialog's footer
  slot. SearchSelect `onQueryChange`. The toggle's data default was withdrawn (616afdffc) for
  -3's a77b2c324. Frames: 10150, 16465, 17536, 19153, 195268, 195723, 16940 pass; the sheet
  states fail on the chosen chip (design: default, named "chosen") and the dialogs' place (the
  design draws them at the top). `bookings.spec.ts` 8 of 8.
  Not designed yet (kept the old way, or not shown): the row menu (Move, Cancel place), the
  freed toast's undo, a cancel late (the host decides; 12271 not shown), booking into a class
  with places (the desk), "X of Y came", when check-in opens and when a name booked (the host
  does not say yet).
  Faults sent: 16631's QueueGroup rows padding override; the structure check counts a Field's
  own label and description as extra; jobs-schedule's preview cannot resolve
  pack-rostering/client from packs/jobs (not this step's). Programs regions drift (Training).
  Built (stage/screens-11 and design/figcraft-gym through c6142c3f3 merged; 18dd19ea6, bc8ab62f3,
  d66bf3c7f, c4bf3a339, eee9f1230; generator: a slot's padding override drawn as its gap is,
  check: a Field's own frames are the screen's, a part chosen by its props): `x.bookings.classList`
  gives a booked row its `cancelBy` (the host's, as on `mine`); the desk asks the late question
  (12271) once now is past it, else 12948, and the host still decides. The sheet's Book someone in
  is its own press. 16631 passes (0.0%); 8 of 13 staff timetable frames pass: 12271, 12948, 13816,
  14695 and 15580 differ in the harness's dialog place and the page under the overlay, and 13816
  lacks its title's words. `bookings.spec.ts` 9 of 9, with the desk's sheet: cancel a place (the
  minute cron moves the first waiter in) and book someone onto the waitlist.
  Built (gym 1032e6315 merged; 323091cb3, 39a66f67d, 17609b717, 1ac63db7d, 8e1fcc865, 37fdcb7c9,
  2220aeabf, c2f04ffc9): the frames check lays the design's own shell under a frame pictured whole
  (page and what is over it unseen), and an AlertDialog centres on the 648 window as a Dialog does;
  a sheet's scrim gives way to a dialog's over it (one scrim, as the gym draws 12271-15580).
  Generator: a day and time takes its sample's weekday and no year; a field drawn as words in one
  state and through a display helper in another is two props (the work orders' details too); a
  pressed part's handler goes past an arrow in its props. The member website: a timetable row
  opens its class (26969, Book) or a full class's waitlist question (26648, `x.bookings.book`);
  My bookings asks the in-time cancel (27610) or the late one (27290) as the host answers. Frames:
  staff timetable 13 of 13, website timetable and My bookings 10 of 11 (28461: the phone dialog's
  footer stacks, the design draws it in a row). `bookings.spec.ts` 9 of 9.
  Built (c346affc2 and after): the shared dialog and alert dialog footers are a row at every width
  that wraps, their headers left-aligned, as the library draws them (web base regenerated; the
  full frames check moves no other dialog: 387 of 470, no phone dialog newly failing). 28461's
  footer now matches. Corners (6ac717bf8): `rounded-sm` to `xl` follow the brand's radius tokens
  (the library's radius-* roles) where they are set, so a Ghetto dialog is 4 px as drawn; full
  frames 394 of 470 after. 28461's dialog still sits 27 px lower than drawn: the design places it
  off-centre (top 200 in the 760 frame; centred would be 283, the harness's 648 window gives 227),
  raised. parts-links (a012eacfb): a width prop (`breakpoint`) is not a design variant.
  **A customer-facing field change, agreed by the owner on 2026-12-11:** `capacity.get` now tells everyone
  who may ask about a class's places how many wait (never who) and when its waitlist stops moving
  people in (`waitlist: { waiting, closesAt }`, worked out in the host's seam,
  `visibility/capacity.ts`; ADR 0433 amended). `x.bookings.timetable` and `classGet` pass it
  on (`waitlist`); the website's full class reads "Full · 1 waiting" and its dialog says how many
  wait and "a place that comes free before <the cut-off>". The room was already given and said.
  Also agreed on 2026-12-11: with `show: "exact"` an outsider is told how many places the
  record has (`places`), and `requests: { cancel }`, until when a place booked now is cancelled in
  time; the timetable passes them on (`places.places`, `cancelBy`) and the open class's dialog
  says "5 of 14 places left. Cancel for free until 2:30 pm today." (ADR 0433 amended).
  Tests: core `waitlist.test.ts` 20 of 20, `capacity-behaviour.test.ts` 26 of 26, the pack's 37
  of 37, the runner's `bookings-waitlist.test.ts` 11 of 11 (under load, with a longer timeout).

- **Step 8** — in progress — branch `stage/screens-8` — Gym: the member's bookings (phone app and
  website). Built (regions 745fd41fe and bf86510be; generator 37057f0a9: a website frame's page is
  the part under its `SiteHeader`, and a state drawn at one width alone takes one condition at
  both): six generated views in Bookings, `ClassesView`, `ClassView`, `BookingsView`,
  `BookingView` (`bookings-native-timetable`) and `TimetableView`, `MyBookingsView`
  (`bookings-timetable`), with their fixtures. Frames 24219, 24370, 24991, 25263, 25337, 25411,
  25621, 25553, 26351, 28042, 27770, 28332, 27906 pass both checks (13, worst 1.5%). Parts fixed on
  the way: RowAction takes its press on its button (a35cfffac); an open dialog or sheet closes by
  its X (c35c673fe); a heading bound to the brand's heading roles takes its face (2d678a545); the
  structure check compares each part's variant props (48b922ddd); a checklist's rows are one list
  (fcfee9908); a part whose link passes onOpenChange is not given it twice (e1e9ba402). Wired
  on the gym editor's fixes (design/figcraft-gym 5c4ef6224, regions and fixtures regenerated): the
  website's `Timetable` draws `TimetableView` (`timetableProps`) and the new `MyBookings` draws
  `MyBookingsView` (`myBookingsProps`); the phone's `TimetableScreen` draws `ClassesView`,
  `ClassView` and `BookingView` (`classesProps`), and the new `BookingsScreen` draws
  `BookingsView` and `BookingView` (`bookingsProps`). The shared mapping (`byDay`, `dayHeading`,
  `timeAndTitle`, `lengthAndCoach`, `waitlistPlace`, `waitingFor`) is in the Bookings client.
  The old markup is gone. Reached (5ae5c2e8f): My account lists My bookings (`bookings.mine`:
  `MyBookings` on the website, `BookingsScreen` in the app's Account tab) before the timetable,
  now labelled Timetable. The host gives when a booking was made (`x.bookings.mine` `bookedAt`)
  and, while booked and in time, until when a cancel is free (`cancelBy`, from `state.resolve`'s
  new `until`: the class's start less its late-cancel time); `BookingView` shows both. Merged
  stage/screens 4eb58bc9e and design/figcraft-gym e6eaaa4c6: the Hero's kicker is the next class's
  day, My bookings' rows open the drawn Cancel booking (in time or late, as the host answers) and
  Leave the waitlist dialogs. Generator fix 183a19a9c: a link's hole named by its prop inside a
  quoted piece (BackHeader's `line={line}`) is the hole it was. Not designed yet (the old
  screen's way stays, shown around the views until drawn): booking for a child, the agreements
  step before booking or paying, paying for one class (Pay in a website row), the host's answer
  after a press, cancelling from the website timetable (Cancel in a booked row, then Confirm
  cancel or Keep it) and the phone's cancel question (in time or late, as the host says it), the
  website's My bookings with nothing booked, and loading and a failed load. The views' fixed-row
  states (a class the gym cancelled, a place came free) are not used: a cancelled class is a row
  with its status. Design faults, sent to the coordinator: a group's count and the cancelled row
  on the phone are literal; `gym.app.class.action`, `gym.app.booking.cancel` and
  `gym.bookings.cancelNamed` show several texts; `Classes list` is linked to the coach's
  `ClassListScreen` (the undo frames). Waiting on those: 24523, 24679, 24835, 25059, 25127,
  25195, 25485, 26648, 26969, 27290, 27450, 27610, 28461, 28614, 28920. Waiting on data the
  operations do not give (listed, not added): what a membership covers (ClassView's "Booked with
  …" says "your membership or pass"), the cancel-for-free time of a class not yet booked
  (`state.resolve` answers it for a booking only; ClassView's is empty), why the gym cancelled a
  class, a class's capacity. TODO-words: 6 files (the six views). e2e: `bookings.spec.ts` 8 of 8,
  `agreement-blocks.spec.ts` 7 of 7 (on the wired screens), `my-account.spec.ts` 6 of 6 (b030ce876). The staff week timetable part (`WeekTimetable`, 29249) is regenerated from the library's week parts (5964bca25, design/figcraft-gym through ebf509b4b); its phone day (16465) has no region until step 7's `bookings-staff-timetable` is built. `bookings.spec.ts` 8 of 8 after.

- **Step 9** — in progress — branch `stage/screens-9` — Gym: memberships, my code and the door (with the kiosk).
  Built: the memberships queue (bb5e6245f, efcdd2a37; generator 1eb76fd5e, 75681dee0), a
  Memberships block `memberships-queue` (screen `queue`, the gym's Members menu), generated from
  93947 (phone 97125; empty 96671, pause 95309, pause too long 95763; `--unwrap`) and wired to
  `subscription.list` and `person.list`: payment failed, waiting to join, leaving, paused. Frames
  93947, 97125, 103803, 104196, 96671, 95763 pass (worst 4.9%); 95309 waits on the gym editor
  (the library's Sheet is 440 wide, code's 384). My code and the check-in PIN (d98b14efc, docs
  b4360f765; generator a0d8d6af2), a Bookings block `bookings-native-check-in`: `MyCodeScreen`
  over `me.code` (the pack's new `useMyCode`, asked again at `refreshAt`) and the next class today
  from `x.bookings.mine`, the QR the app's (`--draw pattern`); `CheckInPinScreen` over
  `me.pin.set` (`useSetPin`). Frames 82871, 82873, 82877, 82878, 82875, 82876 pass (worst 0.3%).
  Waiting (`apps/screens/waiting`, frames pass, worst 5.0%): the Bookings tab with check-in open
  and checked in (82870, 82872) and the door's Scan a code (86724, 87178, 87336, 87494, 87652,
  87810, 87968), on stage 51 step 4; the member's membership in the app (101944, 101948, 101950,
  101951, 101952, 101953) and on the website (103049, 103051; cancel 103050, 103052), whose card
  and payments are not the host's and whose notice is the owner's (question 3), so
  `memberships-native-mine` and `memberships-mine` keep their hand-written markup; a failed
  payment opened (94401, 100408): tries, next try and card are not the host's. The PIN row shows
  no state and 82876 is not drawn by the app (whether a PIN is set or turned off is not the
  host's); a refused PIN has no words in the design. After design/figcraft-gym e3807108f (keyed
  words take their names as values), 82876 counts the wrong tries: waiting too, since the host
  keeps none per member (ADR 0782 locks a device's name entry), so `CheckInPinScreen` gives
  `count={0}`, never shown. (2026-12-23: both views are taken over by hand, ADR 1770, for the
  members' app; a refused PIN shows the host's reason, and the frames are not checked.) After the gym editor's fixes (merged 7cd5dbdec,
  9fbcdcc31; regenerated e92adee87, 41e9ef841, 0c27e1b57; generator 98bc12a24, 581a146c5,
  5844ed1d9, 26f817dbb): the pause sheet 95309 passes; PinDots draws 1 to 4; the Kiosk part has its
  screen slot. The website's My code (9ad889675, docs ba37a0049), a Bookings block
  `bookings-check-in-code`: `WebsiteMyCode` over `me.code`, its QR the site's (`--draw qr`);
  frames 90146, 90147 pass (0.0%). Waiting (frames pass): the door (85632a861: 83673, 85035,
  84127, 84581, 86270, dark 90266 and 90694; worst 0.4%) and the kiosk (c370b371f: 89971, 89972;
  89973 waits on its design: its words are drawn white on white). Not built: signing someone up
  (94855, OptionCard's radio group) and ending (96217, 100566: the owner's notice). TODO-words:
  13 files (adds bookings-check-in-code, door, kiosk). e2e: memberships.spec.ts.

- **Step 10** — in progress — branch `stage/screens-10` — Gym: training (the member's app, the coach, a class's session).
  18 regions generated (`--literal --page`) with fixtures: Training, Session, Exercise (and rest,
  no signal, not saved), Timed, Timed running, Set, Finish, Done, History, Past session, Correct
  set (and refused), Progress, Exercise progress, Class session, Class levels, Coach's client,
  Client session (and its log sheet), Log set. Wired: Today (TodayScreen: x.programs.today, which
  now says who assigned the latest program, `coachName`, 0964f018b; x.programs.progress),
  History (past sessions, a session set by set, a set corrected or removed: logUpdate, logRemove
  through `useRemoveSet`), Progress (progress, history), the session's lines (`describeSets`).
  Generator: phone presses, a sheet one width opens in AtWidth, currency only for money, words
  with values (`key: words {name}`), `--press root=onPress`, a set cell typed in. Frames: 33 of
  33 match. TODO-words: 95. e2e: programs.spec.ts passes (4 journeys).

- **Step 11** — in progress — branch `stage/screens-11` — Gym: programs (the builder, the bank, publishing).
  Generated with fixtures: the builder (BuilderView, 17 states, phone), Weeks, Programs (desk and
  phone), History (web), the bank (BankView: main, empty, open) and 18 waiting screens
  (`apps/screens/waiting/programs`: goals, assessments, coverage, intended balance, training
  profile, my results, photos, coaches); parts in `programs-parts` (ProgramLine, ProgramSession
  and others). Wired: Programs (ProgramList over usePrograms, drafts then published, New program,
  the assistant's draft), the exercise bank (ExerciseBank over useBank, `x.programs.bankUsage`,
  new: how many programs use each exercise, a coach's too; filters by equipment, body area and
  level; a row opens the exercise; Edit only for who may change it). Not designed yet, kept below
  their views: the add and edit exercise form, Import and Draft from the bank. Gaps: a program's
  maker (who) and running weeks wait on the host. Generator: a screen presses a part by its name,
  a row's field another row names stays, a chooser is named by its words (allEquipmentSelect).
  Frames check: an open menu's content is compared as its own. Phone parts: a section heading's
  line height follows the brand's size, and a list leaves the divider to a row that draws its own.
  The builder is a wide working surface: ProgramEditor sets `--page-max: 100%` (PageLayout's fluid
  width), so its page header runs the page's width; ProgramPage is generated, so the builder screen
  holds the setting; the frames check draws those two screens at the same width (frames.json
  `"pageWidth": "fluid"`). Frames: 87 of 87 programs frames match (after gym 6579f95e4: the BarChart rule
  for the running picture and assessment results, library 137/139, PlanCells that fill). TODO-words:
  803 across 44 files. e2e: programs.spec.ts passes (4 journeys; the equipment save now waits for
  the host); programs-native-session.spec.ts follows the redesigned session (tick a set, the rest,
  a done set's Effort stepper and Save set). Docs pictures re-shot after the phone list fix.
  After gym 85573ab36 the set editors' Stepper captions are values: SetView and CorrectSetView take
  unit, unit2 and unit3, and the session and history screens pass "s" for a timed set ("reps"
  otherwise), "kg" and "RPE"; CorrectSetView's steppers are three props, as SetView's are.
  The open program's editor is the designed screens (branch `feat/program-builder-designed`):
  BuilderView, WeeksView and HistoryView wired through the pack's client (`client/builder.ts`
  reads a layout into their rows; one design state at a time, `builderState`), the document,
  side panel and phone sheet drawn by hand in their places (`builder-parts.tsx`); the stage 41
  editor is deleted. A coach reads a program's published version (`record.version` joins a pack
  role's writes). Generator: `--draw` takes a layer id, in a part's slot too. Frames: the
  builder's 18 frames with hand-drawn places are listed in frames-checks.json.

- **Step 12** — in progress — branch `stage/screens-12` — Gym: progress photos
  Built (the commit naming this line), all waiting on stage 93 step 3a and stage 56 step 3 (private
  photos and photo items), generated `--literal` into `apps/screens/waiting/programs/`: the
  member's photos (191486; none, one, after a delete), compare (192172, the body; also drawn at 320
  and 430), a photo (192438; shared, a coach took it, deleting), the photo item in a session
  (193027; the first, the camera, not sent, storage full) and the coach's photo item in a class
  (208585, and dark). 10 of 19 frames match; the BackHeader lines are the fixtures' samples. Held
  for the design: the coach's take-a-photo (193525 and its sent, deleting, sending, no signal and
  storage full states, and the dark ones) and photos a client shared (194146, nothing shared) draw
  Native / Camera and Native / Photo on a staff web page. Faults sent: the Photo instances are
  stretched to other shapes than the part's 171 by 228 (358 by 150, 215 or 300; 114 by 150); the
  gym's Photo tile and Photo row are web parts drawn in the phone app's screens. TODO-words: 63.

- **Step 13** — in progress — branch `feat/screen-words` — The words. Trade done: stage 94's words
  files are not built yet, so each trade pack has one at stage 94's path, written from the design
  with a `t()` that fills `{name}` values (`packs/jobs/messages/en.ts` 406 keys,
  `packs/rostering/messages/en.ts` 60, the waiting Stock screens' `apps/screens/waiting/stock/messages/en.ts`
  218); its checks take them over. The trade file's text is a word key or `{field}` data (the rule:
  design/README.md, What a part's layers mean): about 4,100 layers named with FigCraft's CLI, 489
  keys whose words held data made words with values, 7 samples written as the display helpers say
  them. The 85 trade regions are generated without `--literal` (`gen.mjs`: an option's value is
  data, a row's words with values are drawn when given, a toast's values are not the screen's, a
  nested part is given its zone and the raw value it formats, an amount written round is drawn
  round); their hand code and fixtures follow. Trade `text-not-key` 4,077 to 0; `TODO-words` 3,108
  to 1,233 (none in a trade region; the gym's 92 regions and the library's 5 are left). Frames:
  486 of 493 match (the one failing, `programs-builder` 177075, is the gym's and unchanged).
  Gym done (branch `feat/gym-screen-words`): words files at stage 94's paths for Bookings
  (`packs/bookings/messages/en.ts`, 98 keys), Programs (282) and Memberships (43), the waiting
  screens reading their pack's. About 990 gym layers named with FigCraft's CLI (the 649 the faults
  check found, and the class sheet, the staff timetable's open class and a session's line it did
  not); a day's, the phone class list's and the staff timetable's open class's group labels are
  `{label}`, as the groups are the day's and a waitlist is drawn only when someone waits.
  Every gym region is generated without `--literal`; its hand code and fixtures follow.
  `gen.mjs`: a word key in a row is not renamed as the row's field. Gym `text-not-key` 649 to
  0; `TODO-words` 1,233 to 21, all of them hand code (Bookings' booked counts and errors,
  Memberships' queue lines, a few of Jobs' and Rostering's). Frames: 487 of 493 match, 0 fail.
  Left: those 21.

## Questions for the owner

None blocks the build; each has the default the build takes.

1. **The frame before the slices.** Stage 86 step 1 (the slice shell in the app) is not built. The
   screens are built as the page inside today's frame and compared on the page's box. Default: go
   ahead; the shell is checked once when stage 86 lands.
2. **Tradies is not in this repository** (stage 92). Its screens are built in the Jobs and Rostering
   packs, tested on the fixture product, and the Tradies menu is the private repository's. A work
   order's agency number and spending limit, and the limit's refusal, are fields and a rule only
   the trades product holds (stage 91 step 3): the screens draw them as record fields when present,
   and the refusal frames wait. Default: that.
3. **The gym's memberships.** The designs show weekly billing, 4 weeks' notice and a member pausing
   by themselves; the platform bills monthly, ends at the period's end and lets only staff pause
   (gym `OPTIONS.md`, last section). The frames for ending, cancelling and pausing wait on his
   choice. Default: they wait.
4. **Runs and the map** (Plan the day, the crew's My day) have no stage. Default: generated and
   waiting; a stage is specced when he asks.
5. **Stage 58 step 6 and stage 39 step 7** named the timesheet, time off and Jobs screens. This stage
   builds the ones the designs draw; those steps keep the rest. Default: their specs get a dated
   note when this stage's steps are built.
