# Stage 95: The shared parts, from the design library

**Note, 2026-12-23:** a record of its time. FigCraft, the design library, the generator and the three
checks are gone ([ADR 1830](../adr/1830-figcraft-is-retired-and-every-view-is-hand-owned.md)). The
shared parts stay, and so does the accessibility check, `design/tools/parts-a11y.mjs`.

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[ADR 1210](../adr/1210-design-and-code-kept-in-step-by-three-checks.md) (this stage's decision),
[ADR 1120](../adr/1120-declared-screen-patterns-and-bindings.md) (declared patterns as shared parts);
[`design/README.md`](../../design/README.md) (the library, its pages and its rules),
[`packages/ui/README.md`](../../packages/ui/README.md) (the shared parts and the base layer),
[`docs/ui-rules.md`](../ui-rules.md) and [`docs/screen-standards.md`](../screen-standards.md);
[`apps/screens/README.md`](../../apps/screens/README.md) (how blocks are drawn with dummy data,
which the parts checks reuse). Code: `packages/ui/src/components/`, `blocks/native-base/`, the
app's parts in `apps/app/src/components/`, and the checks in `design/tools/parts-*.mjs`.

Status: **spec agreed (2026-12-09)**. The owner agreed the plan that day: every library part gets
its code part, three checks prove code and design match, and the stage is done when all three pass
with nothing missing. What this spec decides beyond that is listed under "Decided by this spec, open
to override".

## Goal

Every part in the design library (`design/library.figcraft`) has its code part, and three checks
prove that the code draws what the design draws:

1. **Links**: each part names its code part (FigCraft's Code Connect), and its variants are that
   part's props.
2. **Styles**: each variant's fills, strokes, corners, padding, gap, sizes and fonts are the code's.
3. **Pictures**: each variant matches a photograph of its code part, within a tolerance
   (FigCraft's `inspect.compare`).

The parts are built from the design by a generator (step 2), in the house style, and checked by the
three checks; a person or agent writes by hand only what the generator cannot draw.

The stage is done when all three pass and `design/parts-known.json`, the list of what differs
today, is empty and deleted.

## What exists today (the library and `design/figcraft` at 2026-12-09)

- **The library** has 366 parts (component sets, and components outside a set) with 911 variants:
  191 on Components (90 of them icons), 17 on App shell, 98 on Patterns, and 60 on the Native
  pages (10 of them icons). The Patterns page holds the Tradies queue, record and schedule parts
  and the gym's builder and chart parts, all drawn and none built.
- **Code links.** 251 parts carry a FigCraft code link (source, export, template, and for 12 of
  them which design value is which prop value; 90 are the icons, linked to `lucide-react`), exported to `design/figcraft.connect.json` and
  `design/figcraft.native.connect.json`. Nothing reads them. Some name a whole screen rather than
  the part (`TaskRow` names `TaskList`, `ShiftCard` names `RosterWeek`); five name an export
  that is gone (`AppHeader`, `FullLayout`, `MyTasks`); `Toast` names a `toast` that
  `sonner.tsx` does not export.
- **By eye** (an agent's reading of the library against the code, 2026-12-09): 107 parts match, 14
  differ, 34 have their code in the app or a pack, 113 have no code.
- **The code.** `packages/ui` has 37 component files (shadcn's and ours); `blocks/native-base`
  has 14 (the phone's Text, Button, Row, List, Field, DatePickerField, EmptyState, TabBar, Screen,
  Sheet, BackHeader, Stepper, SearchField, Icon). The staff app's frame and list, record, task and
  Today parts are in `apps/app/src/components/` and a route file; the roster's are inside
  `packs/rostering/blocks/rostering-week/`.
- **Drawing parts.** `apps/screens` draws every block with dummy data on Vite, in Chromium, with
  react-native-web for native blocks, for the docs site's pictures. The parts checks use the same
  page build (`apps/screens/parts.html`).

## Decided by the owner (2026-12-09)

1. Every component in the design library has its code part, or is marked design-only (page frames
   and story frames).
2. The link is explicit, in the component. Amended the same day (the coordinator, for the owner):
   the link is FigCraft's Code Connect (`codeConnect.set`: source, export, and a values map from
   design value to code value), not a description line; the repository's copy is
   `codeConnect.export`'s `figcraft.connect.json`.
3. Three checks: links (exact, in `pnpm lint`), styles (exact, in `pnpm lint` or the stage's
   run), pictures (within a tolerance, run in the stage, a gate later).
4. General parts live in `packages/ui` (web) and `blocks/native-base` (native); a part only one
   pack uses may stay in that pack, and the check follows the link there. General parts found in
   `apps/app` move into `packages/ui`.
5. A generator from FigCraft to our code is built first (amended the same day), and the build
   groups start from its output instead of writing parts by hand.
6. The build is in parallel groups with few shared files: charts, the app shell, the Tradies parts,
   the gym's parts, the native parts, and the parts that differ with the moves. The stage ends when
   all three checks pass.

## Decided by this spec, open to override

- **The links of parts not built yet** are in the repository's `design/figcraft.connect.json` and
  `design/figcraft.native.connect.json` (codeConnect.export's format: component, language,
  importPath, name, template, source, values, notes), each naming where its code will go
  (`packages/ui/src/components/queue.tsx#WorkRow`), so the baseline says which file each step
  writes and the check fails "links to nothing" until it exists. The design agents are editing the
  library on `design/figcraft` now; once they are done, `codeConnect.import` loads these into the
  library (step 9). Until then a design agent who runs `codeConnect.export` imports the
  repository's file first, so the links of parts not built yet are kept.
- **A link in the library and one in the repository that disagree fail:** one is stale.
- **What a values map cannot say is in `design/parts-checks.json`,** by part name: a variant value
  that sets several props or leaves the prop out (`Native / Button` `state=busy` is `busy`), and
  the variants that are not props, declared, never guessed: `as: width` (`breakpoint`: desktop is
  1280, phone 390), `as: text` (`content`: empty or filled words), `as: pseudo` (`state` hover
  and focus, drawn by pointing at or focusing the part), `as: data` (the part with other data, a
  picker with few or many options), `as: parent` (a prop of the part it sits in: an avatar's badge
  takes the avatar's `size`), `as: inside` (the part it sits inside: `Kbd` in a tooltip), `as:
  method` (`toast.success`). The design's `invalid` is `aria-invalid`. A variant value
  "default" or "false" is the prop left out when the prop is optional. The same file lists the
  design-only parts with why.
- **A packages/ui export with no part of its own** is listed in `parts-checks.json` as code-only
  with why: no look of its own (31: Radix roots, triggers, portals and providers), or drawn inside
  another part (56: `CardTitle` inside `Card`, `TableCell` inside `Table`). A new export is
  neither until someone lists it.
- **The look compared is the library's default,** Composable OS in light: Theme's first mode and
  Brand's. Brands and dark are variables, compared once each against `packages/ui`'s theme
  ("theme" lines in check 2); they are not drawn per variant.
- **Checks 2 and 3 stay out of `pnpm lint`.** They need the install's Vite and Playwright, and
  check 3 FigCraft (about 45 seconds and 4 minutes for every variant); `pnpm lint` runs without
  them. They run in the stage, with `--known`, and gate in step 9.
- **Each check prints one line a problem** in the form `<Part> <variant>: <what> in design, <what>
  in code`, sorted, so the known list is a diff anyone can read.
- **Generated code is a draft for the house style, not pasted.** `inspect.designContext` and
  `inspect.componentCode` give each component's tree, tokens and React; the generator (step 2)
  turns that into code in `packages/ui`'s own style: shadcn's structure, `cva` for variants,
  theme variables (never a raw value), the display helpers for money and dates, `data-slot` on
  the outer element. Build sessions start from its output and never commit FigCraft's generated
  React as it comes.

## The link (check 1, `design/tools/parts-links.mjs`)

Reads `design/library.figcraft`'s `document.json` from the zip (no FigCraft): each part's Code
Connect link and its values map, and the links in `design/figcraft.connect.json` and
`design/figcraft.native.connect.json`. Reads the linked files with the TypeScript compiler (a
prop's values are its union of literal types). In `pnpm lint` as `node
design/tools/parts-links.mjs --known`. It fails on:

- a part with no link, or a library link and a repository link that disagree;
- a link to no file, no export, or an export that is not a component;
- a general part whose code is in `apps/` (step 8 moves them);
- a variant value no prop value matches (through the values map and `parts-checks.json`), and a
  prop value no variant draws (`ChartLegendContent: code verticalAlign=middle has no variant in
  the design`);
- a component `packages/ui` or `blocks/native-base` exports that no part links to and the
  code-only list does not hold.

`codeConnect.list {unmapped: true, root}` in FigCraft says the same about the library's own links;
the check also covers the repository's file and the props. `--write-known` writes today's problems
to `design/parts-known.json`; `--known` fails on a problem not listed and on a listed one that is
gone, so the list only shrinks.

## The styles (check 2, `design/tools/parts-styles.mjs`)

Each variant of a linked part is drawn on `apps/screens/parts.html` (Vite's dev server, Chromium;
a native part through react-native-web, in a column as a React Native view sits) with the props it
maps to and the words its text properties hold, at the variant's width. Its outer element (by
shadcn's `data-slot`, else the first element drawn) and its first words are measured and compared
with the variant's own layer and its first text layer:

| Measured | Compared |
| --- | --- |
| Fill, stroke colour, text colour | A colour the design binds to a Theme variable with that variable in `packages/ui`'s CSS, by name; any other by value (within 2 of 255 a channel). A fully see-through colour is none |
| Stroke width | Each side drawn |
| Corners | Each corner; two pills of any size agree |
| Padding, gap | The four sides; the gap along the layout's direction, where there are two children or more |
| Width, height | Where the design's is fixed |
| Font | Family, size, weight, line height |

A part that cannot draw alone (a menu item outside its open menu, a part that reads the host) is
listed as "not drawn" with why. The fix is a preview of its own, `apps/screens/parts/<Part
name>.tsx` (a phone part's `Native / Row` is `Native-Row.tsx`), which takes the variant's values
and returns what to draw; the check uses it when it is there. A part from `apps/app` cannot draw
alone until it has moved (step 8).

`--known` and `--write-known` work as check 1's, on the list's `styles`.

## The pictures (check 3, `design/tools/parts-pictures.mjs`)

The page draws each variant's code part as check 2 does, at 2x and at the variant's width, and
photographs its outer element (`.scratch/parts-pictures/code/`, which git ignores). FigCraft
draws each variant's own box from the library (`file.export` at 2x with `includeBoundingBox`, so
a shadow is cut off as the photograph cuts it), read only (a run with no `--out`, a hundred
variants a run), and its `inspect.compare {id, path, density: 2, tolerance: 24}` says whether the
sizes match and names the layers that differ, each by position, colour or content. The share of
the picture that changed is measured by the check: the two pictures' difference, the pixels over
24 of 255, worn down by one pixel (ImageMagick's `-morphology Erode Square:1`, as
`design/tools/slot-parts.mjs` does). A variant fails when over 5% is left or the sizes differ; the
line names the first three layers (`Button: 5.6% differs; label (content)`), and the photograph
and the design's picture are copied to `.scratch/parts-pictures/failed/`. `--numbers` prints what
every variant measured. `component.playground` draws a variant with other property
values without changing the library, for a part whose variants do not cover what a step needs to
see.

Why it is worn down (found in step 5, 2026-12-09): the two sides draw the same Inter. The words'
widths match to the pixel, FigCraft's picture is the same with and without the system's fonts, and
static Inter files on the page change the result by a tenth of a percent. What differs is how the
letters are drawn: FigCraft places a baseline where the line's metrics put it and Chrome rounds
the font's ascent and descent first, so a line of words sits one device pixel higher or lower, and
Chrome's ink is about a tenth heavier. Both are a pixel thick along the letters' edges, which the
wearing down removes; a part that moved, changed colour or changed size is thicker and stays. A
change of a few words in small letters is thin too: the styles check (check 2) is the one that
reads the words. The check becomes a gate in step 9.

## Where a part lives

- A general part, used by more than one pack or by the app's frame: `packages/ui/src/components/`
  (web) or `blocks/native-base/` (phone), one file per family of parts.
- A part only one pack uses may stay in that pack; its link names it there, as its own export (the
  roster's `ShiftCard` in `packs/rostering/blocks/rostering-week/`, not `RosterWeek`).
- Nothing the library draws stays in `apps/app`: the presentational part moves to `packages/ui`
  and takes its data as props; what reads the host (hooks, routes, operations) stays in the app and
  draws the part. The list views stay the app's screens (ADR 1051), made of these parts.

## Suggested build order

Step 1 builds the checks, step 2 the generator. Steps 3 to 8 need step 2 and are independent of
each other, so they can be built at once in their own worktrees: each writes its own files, and they
share only `design/parts-known.json`, from which each removes its own parts' lines (one line each,
sorted, so the removals merge). Step 9 is last.

Each of steps 3 to 8, for each part in its group:

1. Generate the part where its link says (or move it there) with step 2's generator, which writes
   a prop for each variant property and its values, the words from the design's text properties,
   and nothing the design does not draw. A part that draws rather than lays out (the charts, the
   map and its markers, the keypad) is written by hand, from the generator's draft.
2. Add a preview in `apps/screens/parts/` where the part cannot draw alone.
3. Run the three checks on the group's parts (`node design/tools/parts-links.mjs`, `node
   design/tools/parts-styles.mjs <Part> …`, `node design/tools/parts-pictures.mjs <Part> …`)
   until the part's lines are gone, and open each failure's picture.
4. Where the design is wrong rather than the code, say so in the PR; the design agents change the
   library, never the build session.
5. Remove the part's lines from `design/parts-known.json` (`--write-known` with the group's
   parts, then check that only its own lines went).

### Step 1: the three checks and the baseline

The checks, the parts page, the Code Connect links of the parts not built yet and
`design/parts-checks.json`, seeded from the library and the inventory, check 1 in `pnpm lint`, and
the baseline ([`assets/95/baseline.md`](assets/95/baseline.md)).

### Step 2: the generator

Design to code in the house style: from `inspect.designContext` and `inspect.componentCode` and
each part's Code Connect link, it writes the part into the file its link names, in `packages/ui`'s
own style (shadcn's structure, `cva` for variants, theme variables, `data-slot`, the display
helpers) or `blocks/native-base`'s (`theme.ts`, React Native's `StyleSheet`). What it writes is
between generated-region markers, so a hand-written part of the file (a handler, a hook) is kept
when it runs again; `--check` fails when a generated region differs from what the library would
generate now (drift), and runs in the stage beside the three checks. Built on its own branch
(`stage/ui-parts-codegen`) from step 1's; it reads `design/figcraft.connect.json` in Code
Connect's export format.

The generator ships with tests and runs in `pnpm lint` (`design/tools/gen.mjs --check`). A design
passes when `gen.mjs --faults` reports none for it: text layers named by word key or `{field}`,
every instance linked, every link with a place for each slot's content, theme roles present in code.
A generated part or screen is accepted at 5% or less of its picture changed, measured as the
pictures check measures it (the difference worn down by one pixel, so that the one-pixel offset of
a line of words and Chrome's heavier ink do not count: see "The pictures").

### Step 3: the charts (group a, 9 parts, web)

`packages/ui/src/components/bar-chart.tsx`: `Bar`, `BarColumn`, `BarChart`, `BarCell`, `Tick`,
`MeasureRow`, `LegendKey`; `radar-chart.tsx`: `RadarChart`; `heat-map.tsx`: `HeatCell`. Drawn as
the `dataviz` skill and design/README.md's chart rules say: one colour, `chart-1`; a reference is
a tick or a grey bar; bars start at zero.

### Step 4: the app shell (group b, 7 parts, web)

`packages/ui/src/components/slice-shell.tsx`: `SliceShell`, `TopBar`, `SliceLinks`,
`SliceLink`, `SliceSidebar`; `site-header.tsx`: `SiteHeader` (`SiteHeader / desktop` and
`/ phone`). The slices are stage 86's (ADR 1080); this step builds the parts, which the app's
frame then draws.

### Step 5: the Tradies queue, record and schedule parts (group c, 33 parts, web)

`queue.tsx`: `Queue`, `QueueGroup`, `WorkRow`, `RowAction`; `item-sheet.tsx`: `ItemSheet`;
`list-and-item.tsx`: `ListAndItem`, `PaneHeading`, `PaneActions`; `party-card.tsx`:
`PartyCard`; `status-step.tsx`: `StatusStep`; `timeline.tsx`: `TimelineEntry` (the designed
part, not the app's older timeline); `spending-limit.tsx`: `SpendingLimit`; `board.tsx`:
`BoardColumn`, `BoardCard` (the app's board view draws them); `messages.tsx`: `TextMessage`,
`MessageDraft`; `photo.tsx`: `Photo`; `paper.tsx`: `Paper`, `PaperHead`, `PaperText`,
`MoneyLine`; `schedule.tsx`: `VisitChip`, `VisitBlock`, `DriveSegment`, `DayNote`, `HourRow`,
`NowLine`, `RunHead`, `PersonBand`, `DayHead`; `told-card.tsx`: `ToldCard`;
`option-card.tsx`: `OptionCard`; `setting-sentence.tsx`: `SettingSentence`. All in
`packages/ui/src/components/`.

### Step 6: the gym's builder parts (group d, 30 parts, web)

`outline.tsx`: `OutlineGroup`, `OutlineRow`, `OutlineSubRow`, `OutlineText`, `OutlineBody`;
`contents.tsx`: `ContentsGroup`, `ContentsRow`; `step-track.tsx`: `StepTrack`, `Step`;
`set-line.tsx`: `SetLine`, `SetCell`; `side-panel.tsx`: `SidePanel`, `PanelGroup`, `PanelRow`,
`PanelStack`, `PanelText`, `PanelNote`; `to-check.tsx`: `ToCheck`, `ToCheckItem` (and
`ToCheckItem / phone`); `plan-grid.tsx`: `PlanGrid`, `PlanTop`, `PlanHead`, `PlanColumn`,
`PlanRow`, `PlanCell`; `inline-edit.tsx`: `InlineEdit`, `InsertPoint`, `StatusText`;
`assistant-message.tsx`: `AssistantMessage`. All in `packages/ui/src/components/`: another
product's builder uses the same parts (design/README.md).

### Step 7: the native parts (group e, 32 parts)

In `blocks/native-base/`, each named in `block.json`: rows (`GroupHeading`, `StockRow`,
`QuantityRow`, `CheckRow`, `CountRow`, `PickRow`, `OptionRow`, `ItemRow`, `Fact`), segments
(`Segments`), notices (`Notice`, `NoticeBar`, `Banner` in `notice.tsx`), the keypad (`Keypad`,
`Key`), `ActionBar`, `Route`, the display (`Display`), the photo and camera (`Photo`,
`Camera`), map and run (`VanMarker`, `StopPin`, `DepotMarker` in `map-markers.tsx`,
`PullUpSheet`, `MessageDraft`, `RunStop` and `DriveLeg` in `run-stop.tsx`, `StripCard`), and
the member's session (`SessionItem`, `SetRow`, `StepTrack` and `Step` in `step-track.tsx`).
`Native / MapBase` (the map's tiles), `Native / StatusBar` and `Native / HomeIndicator` (the
system's) are design-only.

### Step 8: the parts that differ, and the moves (group f)

- **Differ** (the check's lines, not only the 14 found by eye): `ChartLegendContent` (`middle`),
  `Field` (`responsive`), `Sidebar` (`side`, `collapsible`, its states), `Tabs` and
  `TabsTrigger` (`line`, the active tab), `ToggleGroup` and `ToggleGroupItem` (`size`, a
  pressed item), `ItemButton` (`variant`, `size`, `pressed`), `Label`, `ScrollArea`,
  `SearchSelect`, `SelectItem`, `CommandItem`, `DropdownMenuRadioItem`,
  `DropdownMenuSubTrigger`, `TableRow`, `AlertDialog` (`action`), `Toast` (its link);
  `Native / Text` (`size`, `weight`, `fit`), `Native / Button` (`destructive`),
  `Native / DatePickerField` (`mode`), `Native / Tab`, `Native / BackHeader` (`action`), and
  the native icons (`tone=primary`).
- **Moves to `packages/ui`** (each part its own export): `AppHeader`, `AppSidebar` (and `/ phone`),
  `PlaceTabs`, the shell (`Shell / desktop`, `/ phone`, `/ phone · menu open`), `PageHeader`
  (with `longTitle`), `PageCount`, `SaveBar`, `ListToolbar`; `TaskRow`, `TaskList`, `TaskBucket`;
  `DataTable`, `DataTableHead`, `DataTableCell`, `DataTableRow`, `DataTableNumberCell`,
  `SelectionBar`, `ViewTypeSwitcher`; `RecordLayout`, `RecordHeader`, `RecordTab`,
  `RecordTabsBar`, `RecordSection`, `DetailItem`; `TodayTile`, `TodaySection`, `TileRow`;
  `ErrorState`.
- **The roster's parts stay in the pack,** each its own export: `ShiftCard`, `CandidateRow`,
  `WeekHeader`, `DayColumn`, `WeekCalendar`.

Step 8 may be split by those three lists if that helps; they touch different files.

### Step 9: the links in the library, and all three checks passing

Once the design agents are done with `design/figcraft`: `codeConnect.import` loads
`design/figcraft.connect.json` and `figcraft.native.connect.json` into the library, which is
published and exported again, so every link is in the library; one font file for both sides of
check 3; checks 2 and 3, and the generator's `--check`, in CI's design job (or `pnpm lint` where
it has the install); `design/parts-known.json` empty and deleted, and the `--known` switch with it.

## Dependencies

- The design agents' work on `design/figcraft`, for step 9 and for any design fix a build step
  finds. Steps 2 to 8 read the library and never write it.
- The generator (step 2) for steps 3 to 8.
- Stage 86 (slices, ADR 1080) for where step 3's shell is used; not for building the parts.

## Migrations and numbers

Block DC: no migrations; ADRs 1210 to 1219 (ADR 1210 written).

## Risks

- **A known list that grows.** `--write-known` is for a step's own parts; a PR that adds lines
  for parts it did not touch is refused in review.
- **Previews that bend the part.** A preview draws the part with the variant's values and nothing
  else; one that sets a class or a style to pass is a finding, not a fix.
- **The library changing under a build.** The design agents keep editing; a check run against a
  newer library can show new lines. A build step merges `design/figcraft` before its last run.
- **Fonts** (check 3, above), until step 9.
- **Generated code that drifts from the house style.** The generator's output is reviewed like
  hand-written code; a pattern it gets wrong is fixed in the generator, not by hand in one part.

## Status

Spec agreed (2026-12-09). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — built — commit 360e84485 — The three checks and the baseline: ADR 1210, no migrations; links 214 problems (8 to 12 s, in `pnpm lint`), styles 707 differences (44 s), pictures 543 failures of 560 variants (230 s), all in `design/parts-known.json` ([baseline](assets/95/baseline.md))
- **Step 2** — built — commit 8dee499f0 — The generator
- **Step 3** — built — commit b34fd2bcd — The charts: `bar-chart.tsx` (Bar, Tick, MeasureRow, LegendKey, BarColumn, BarChart, BarCell), `heat-map.tsx` (HeatCell), `radar-chart.tsx` (RadarChart, and RadarMark, code-only), by hand as elements and SVG; no ADR, no migrations; links and styles report nothing, pictures 0 to 1.3% except LegendKey 6.7% (an all-text picture: the font); BarChart is only its slots and has no picture; the checks now use a part's own preview for a data variant and `alone` in `parts-checks.json`
- **Step 4** — built — commit fdbf65d1b — The app shell: `slice-shell.tsx` (SliceShell, TopBar, SliceLinks, SliceLink, SliceSidebar) and `site-header.tsx` (SiteHeader, and SiteHeaderPhone for `SiteHeader / phone`: two exports, where the spec names one), generated; no migrations, no ADR. The generator takes a layer the part's own link leaves to the caller (`search={…}`) as a place the caller fills; the checks draw a breakpoint's variant in a window of its width. SiteHeader's links are anchors (a link's `…Href` in the part's own code link), the current one `aria-current`. Also `data-table.tsx`: `DataTableRow`, generated, its cells its children (the rest of DataTable is step 8's). A toast over a screen generates as a note of its call (a `raw` link). The pictures check allows 2px of size. Nothing in apps/app moves here: the app's slices and frame are stage 86 step 1's, on `feat/stage-86-step-1-foundations`, not on this branch
- **Step 5** — built — commit 6a6a63cd4 — The Tradies queue, record and schedule parts: 32 parts generated and ItemSheet by hand in `packages/ui`, all linked; pictures 0 to 1.6% under the worn-down measure this step gave the check; the theme takes the library's destructive, muted-foreground and button-destructive-bg. The Tradies file's own parts: 23 generated into `packs/jobs/blocks/jobs-parts` and 5 (Arrival, Next visit, Visit heading, Trade app and its tabs) into `packs/jobs/blocks/jobs-native-parts`; the generator writes a block's base-layer imports on the web and the phone, `paper`, `photo`, `queue` and `schedule` join `blocks/web-base.mjs`, and the phone's Text takes the design's size and weight. All are generated with `--literal`: regenerate Letterhead, PartsFilter, VisitsToArrangePhone, Arrival, NextVisit, VisitHeading and TradeAppTabs with keys when stage 94's words files land. Left: RowAction's done state 4px taller (Button's inline size, step 8); Week head and Run heads are slots now, as Week days is; Week day's slot is empty in its component, as Week days' and Crew week's are (content there changes no code); Report facts and Report send (the app's details parts, step 8); Trade app takes the set of tabs to draw (crew, store) and fills its place. The generator writes a prop that takes a list of entries (TabBar's tabs, each a Native / Tab) as an array of objects through the entry's link (`entry`), and a part holding only entries as a constant with one list for each value of its property
- **Step 6** — built — commit d1625fc99 — The gym's builder parts: 30 parts in `packages/ui`, generated (`contents.tsx`, `outline.tsx`, `step-track.tsx`, `set-line.tsx`, `side-panel.tsx`, `to-check.tsx`, `plan-grid.tsx`, `inline-edit.tsx`, `assistant-message.tsx`), their presses, typing in place and accessibility by hand around the regions (`pressable.tsx`, `hooks/use-edit-in-place.ts`); no migrations, no ADR. The generator gains `--press` on the web, `--edit` and `--phone` (ToCheckItem and `ToCheckItem / phone` are one part), folds hover into a variant named `rest`, and draws a stroke the layout leaves out as an inset ring. `PageCount` moves to `packages/ui` (`page-header.tsx`), and a library link still naming `apps/` yields to the repository's. RadarChart's axis names follow one rule in the library and the code. Links and styles report nothing; pictures 0 to 0.3%. Eight library links now place their slot's content (ToggleGroup, Sheet in `SheetBody`, Dialog, DropdownMenu, Alert in `AlertAction`, CommandGroup, Native / List, Native / Screen), and the generator leaves out a part only the design draws (`designOnly`). The gym file's own parts, with `--literal`: 14 generated into `packs/programs/blocks/programs-parts` (ProgramLine, ProgramLinePhone, SessionTitle, ProgramPage, WeekBox, PageBand, the six Body frames, PhotoRow, PhotoTile) and WebsitePage into `packs/bookings/blocks/bookings-parts`: regenerate SessionTitle with keys when stage 94's words files land (its more button's name). Then the rest of the gym file's 33. Generated: PinDots into `blocks/native-base`; Week timetable (its day heads are a slot now, changed in the gym file), the four Website timetable and bookings parts and Class sheet into `bookings-parts`; Gym member app, Kiosk and Hero into the new native block `bookings-native-parts`. By hand, as drawings: `line-chart.tsx` in `packages/ui` (`LineChart`, `LineMark`, `ChartPair`), `trend-line.tsx` in `native-base`, and CheckInCode in `bookings-native-parts` (the app gives the QR drawing, as the ticket's; no package). Linked to code that exists: Gym shell to `SliceShell`, Classes list to `bookings-native-class-list`, the dashed and second legend marks to `RadarMark`. Design only, in `design/parts-checks.json`: the shell's tabs and menu (product data, `products/gym/product.ts`), the nine Radar samples (RadarChart's data) and ScanCamera (the camera view the app gives the door's scanner). `PageLayout` and `SaveBar` move to `packages/ui` (`page-layout.tsx`, with no router: the app's file wraps it with its links and scroll memory), and `DetailItem` is generated into `record.tsx`, where the library's link already named it: step 8 takes both as they are. `item-sheet`, `page-layout`, `queue`, `record`, `schedule`, `sheet`, `sidebar`, `tooltip` and the `use-mobile` hook join the web base layer. The generator: a text or data prop only some variants draw is optional; a nested part's prop is found through its chain and its swapped host; a part that wraps one part fills its link's holes from that part; a layer filled with a picture takes it as a `picture` prop and the sample is exported to `assets/` beside the file (`file.exportAssets`); a block that imports the app's own part (`#/…`) is refused; `--local` parts are not held to a link's given props. `design/parts-known.json` is rewritten for the live library, whose links name the files step 8 will write. Regenerate with keys when stage 94's words land: the bookings parts and Hero, Kiosk and Gym member app (`--literal`). The Hero's words over a picture are bound to `native/chromeText`, which is dark in the default theme: a design question, not changed here. PageHeader and SaveBar are drawn by the parts checks now (`apps/screens/parts`): SaveBar and PageHeader's desktop variant match; its two phone variants wait for Button's touch sizes, which the live library has and the code does not yet
- **Step 7** — built — commit f51164b55 — The native parts: 32 parts in `blocks/native-base` from the generator (23 generated regions; Keypad, RunStop, the map's markers, Photo and Camera by hand), their code links with values maps, behaviour tests, and the generator's `--shared`, `--local`, `--press` and `--needs`
- **Step 8** — built — commit b9d9e6fb9 — The parts that differ, the touch sizes and the moves: `size="touch"` on Button, Input, Textarea, SelectTrigger, Toggle, ToggleGroup, TabsTrigger, Checkbox and Switch; the app's parts generated into `packages/ui` (`app-shell.tsx`: AppHeader, AppSidebar, PlaceTabs and the three Shells; `tasks.tsx`, `data-table.tsx`, `record.tsx`, `today.tsx`, `error-state.tsx`, ListToolbar in `page-layout.tsx`), the roster parts into `packs/rostering/blocks/rostering-week/parts.tsx`, Sidebar's seven variants and fifteen native parts linked, Toast and ChartLegendContent drawn; no ADR, no migrations; links 3 problems outside PageLayout's (SidebarInput, SidebarTrigger), styles 255 and pictures 140 known, none of this step's parts among them; deviations: PageHeader and SaveBar are step 6's PageLayout parts (this step's generated ones were dropped at the merge) and still differ from their designs (the checks measure PageLayout's outer element; a long title wraps on a phone); `apps/app` is not switched to the generated parts, which carry no headings, roles, ids, test ids or router links the app's own versions need (AppHeader, AppSidebar, PlaceTabs, TaskList, DataTable, ViewTypeSwitcher, RecordLayout, RecordSection, TodaySection, ErrorState stay the app's until the generator can pass those through); the docs site's block pages are not regenerated (its generator stops on screen pictures already stale on `stage/ui-parts`).
- **Step 9a** — built — commit b667f9fa0 — The generator's semantics and the app on the parts: a text in a heading text style is a heading of its level, and a part's own link says the rest on a `Semantics:` line of its notes (landmark and list elements, a heading by level or by a `<layer>Level` prop, `role:<role>`, `<layer>Props` passed to a layer or to the part inside, words that may be any node); a part's own element takes the rest of its element's props (an id, a test id, a label); a layer the link gives an href is drawn with the caller's `link` component (an anchor without); struck-through and underlined words; `gen.mjs --write`; the convention is in `design/README.md`; no ADR, no migrations. All 184 regions written again. `apps/app` now draws `packages/ui`'s ErrorState, TodaySection, RecordSection, DetailItem, TaskRow, TaskList, TaskBucket, PlaceTabs, AppSidebar (inside the shadcn Sidebar, which stays the frame) and SelectionBar, beside PageLayout, SaveBar and PageCount (step 6); the app's files that remain give them the app's data, words and test ids, and no test changed. The switch was then finished by adding to the library what the app had and the design lacked (the design repository's commit ca79bb5be, merged here): `ViewTypeSwitcher` (a gallery type, each type but the table optional), `TodayTile` (a link or a button, a hover state) and `TileRow`, `ListToolbar` (it wraps), `RecordHeader` (a banner slot; its title column fills the row on a phone), `RecordTabsBar` (a phone layout with the record's short title), `RecordLayout` (a phone layout, the side column first) and `DataTableHead` (a button when its column sorts); the generator gained a link on a pressed layer, words of a part inside as any node, and props on the box of a part the caller gives whole (`design/README.md`). `apps/app` now draws all of these from `packages/ui` and its copies are gone. Deviations: a view type's hint is its button's `title`, not a tooltip; the view types take the design's icons; the record page changes layout at the library's `md` breakpoint (the app's was `lg`); a record tab's count sits beside its trigger as designed, so the tab is named with it (`Overview 1`) and two e2e assertions read that name; a sortable column no longer says ", sortable" to a screen reader (`aria-sort` says the order). The table's rows and cells followed once the design was put right (the design repository's commit 3298a6337): `DataTableRow` is a `tr` whose cells sit straight in it (the Semantics word `none`, and the table's elements, are new to the generator), its active state an inset ring that keeps the row's height, and `DataTableCell` a `td` with a `lines` option (one or two); the app's virtualised table draws them and its own row is gone. One deviation: a sticky cell covers its row's ring, so the app's table draws the ring's edges on its sticky cells (`data-table.tsx`, `STICKY_RING_*`). The library's `DataTable` (the whole table as the design draws it, which the app does not use) still holds its rows in a `div`. The record page on a phone was then brought to its design (the design repository's commit 13bd8dda4): a square avatar is drawn square (an instance's changed corners are now the part's class), the side column comes first (a variant that draws another layer first gives it `order-first`), and the tabs are at touch size, which the design's phone `RecordTabsBar` now holds and the app gives below `md`. `AppHeader` and the Shells wait for stage 86 step 1. Checked on Node 24 after merging step 9b: links 0 problems, styles 0 differences, pictures 0 failures, `gen.mjs --check` 184 regions in step, the generator's tests, `pnpm typecheck`, `pnpm lint`, `stage-status --check` and the docs site's check; e2e today, views-dashboards, people, organisations, deals, records, record-tabs and modern-ui; the People list (an active and a selected row, scrolled sideways), a record page (desktop and phone), Today and Tasks looked at by eye. Not done: the full unit suite was not run whole.
- **Step 9** — built — commit d4d221032 — With 9a's last round (the table rows and the record page on a phone) merged, on Node 24: links 0 problems (366 parts), styles 0 differences (954 variants, 7 meant), pictures 0 failures (940 match, 5 meant, 9 draw nothing of their own), `pnpm lint` and `pnpm typecheck` pass. 9b built (commit 354bb2811; 9a records its own part): every check passes with nothing known: links 0 problems (366 parts), styles 0 differences in 946 variants (7 meant), pictures 0 failures (941 variants, 5 meant, 9 draw nothing of their own); `design/parts-known.json` and `--known` are gone, and a difference that is meant is a part's `intended` in `parts-checks.json`, with its reason (ADR 1210 amended). Both connect files are loaded into the library (`codeConnect.import`, published); the links check reads both files and fails where any two links disagree, and the generator takes what FigCraft cannot hold (`entry`, `drawnBy`, true and false in a values map) from the repository's link. `PageHeader` is its own export in `page-layout.tsx` (a long title wraps; the phone variants pass with Button's touch sizes); the gym Hero's words over a picture are `native/onImage` (light in every theme), in the library, the gym file and `theme.ts`. The library's parts brought to their code (Item muted, CommandEmpty, destructive focus, ItemMedia corners, TabBar's edge, SelectLabel's width); `bookings-native-parts` is noPurchase; the docs pictures are re-shot. No migrations.

## Questions for the owner

None open. The points this spec decided beyond his plan are listed under "Decided by this spec,
open to override".
