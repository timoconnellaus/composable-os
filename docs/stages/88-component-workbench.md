# Stage 88: The component workbench

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md), ADR
[1110](../adr/1110-the-component-workbench.md) (the decisions this stage builds);
[`docs/ui-rules.md`](../ui-rules.md) and [`docs/screen-standards.md`](../screen-standards.md) (the
rules the standards checklist is drawn from); [`packages/ui/README.md`](../../packages/ui/README.md)
(the shared parts and the blocks' base layer); [`apps/screens/README.md`](../../apps/screens/README.md)
(the docs pictures, whose fake client and fingerprint this stage reuses); the plan
`.kim/plans/2026-12-02-generic-components-workbench-and-first-fixes.md`; code:
`packages/ui/src/components/`, `blocks/native-base/`, `blocks/web-base.mjs`,
`apps/app/src/components/` (data-table, views, fields, record, filter-builder, layout,
record-picker, empty-state), `apps/screens/src/fake.ts`, `apps/screens/scripts/blocks.mjs`,
`scripts/check-shared-parts.mjs`, `.github/workflows/release.yml`.

Status: **spec agreed** (2026-12-03). The owner's decisions are those of his interview of
2026-12-02, listed under "Decided by the owner". What the interview left open is decided under
"Decided by this spec, open to override". On 2026-12-03 the owner, having reviewed parts in the
first build, said the workbench "was a better way to review the way things look instead of the
interview dev server" and asked for it to be merged and used to review the new screen work; that
is his agreement to this spec.

## Goal

The owner opens the workbench in a browser beside his agent session. The sidebar lists every shared
part, each marked approved, stale or new. He picks `button`. Its scenarios (default, disabled,
busy, a long label, icon only) are drawn in a grid: phone, tablet and desktop side by side, plus a
narrow container. He switches to dark, then to the client template's look. At phone width the long
label runs out of its frame. He pins a comment on it: "wrap, don't overflow". His agent session
gets the comment, fixes the button, replies in the thread and marks it resolved. He looks again and
says "approved". The agent records it.

A week later a change to the theme tokens touches every part. The workbench draws every scenario
of every part again in the same container CI uses. For the forty parts whose pictures did not
change by a single pixel, it approves them itself. The six that changed are marked stale, with the
approved version beside the new one. CI warns about the six. It fails only where a part met a
standard (44px touch targets, no sideways scroll at phone width) and no longer does.

Every shared part (37 web primitives, 8 native base parts, about 30 of the app's generic parts) is
in the workbench, meets its standards, and has been looked at and approved. From then on no release
goes out with a part that is unapproved or failing.

## What exists today (from the code, `main` at 2026-12-02)

The stock take of 2026-12-02 read every shared part. In short:

### The three layers

- **Web primitives,** `packages/ui/src/components/`, 37 files. Mostly stock shadcn (new-york),
  some changed (button `size="inline"`, alert `warning`, select `none`, table `scroll`, toggle's
  touch height, item's `ItemButton`), some ours (picker, search-select, place-inputs, empty-state).
  The blocks' base layer (`blocks/ui-*`) is copied from these by `blocks/web-base.mjs`, which
  leaves out dialog, popover, command, search-select, dropdown-menu, avatar and tooltip.
- **Native base,** `blocks/native-base/`: Button, Field, List, Row, Screen, Sheet, TabBar, Text and
  `theme.ts`.
- **The app's generic parts,** `apps/app/src/components/`: DataTable and its column picker, the
  views (board, calendar, gallery, ObjectViews, records, saved views), the field widgets and
  FieldsCard, CreateRecordDialog, OptionPicker, RecordPicker, the media pickers, TagInput and
  RowList, Markdown, PageLayout and the infinite helpers, RecordLayout, the record tabs, Timeline,
  History, Tasks, EmptyState and ErrorState, PlacesSidebar, CommandPalette.

### Previews

`apps/screens` draws each block once, at one width, in light, for the docs pictures. 23 of the 37
primitives have a `ui-*` preview; 14 have none (avatar, chart, command, dialog, dropdown-menu, kbd,
place-inputs, popover, scroll-area, search-select, sheet, sidebar, sonner, tooltip). Nothing draws
the app's parts. Its fingerprint (`apps/screens/scripts/blocks.mjs`) hashes a block's files, the
blocks it depends on, its preview and the harness.

### What the stock take found

- **Touch targets:** button is 36px (xs and icon-xs 24px) with no touch growth; checkbox, radio and
  switch are 16 to 18px; dialog and sheet close buttons are bare 16px icons; the board and
  calendar move buttons are 20 to 24px.
- **Phone:** dialog, alert-dialog and the bottom sheet have no max height or scroll; every table
  cell is `whitespace-nowrap`; tabs overflow with five or more; DataTable is a sideways grid at
  390 and a row tap does not open it; the calendar month is at least 42rem; board columns are
  288px.
- **Missing states:** no busy state on the web button (eleven hand-made spinners); no required
  marker on Field and FieldError not linked to its control; a failed load drawn as empty (record
  tabs "No X yet", board "Drop cards here", calendar no error at all, record picker "No matches",
  blocks a FieldError line); 51 of 64 empty states with no action.
- **Machinery on screen:** a raw media id in the video field, enum codes in the filter builder,
  record ids in the record picker, raw `error.message` through `lib/query.ts`.
- **Theme:** the native theme fixes surface, muted, border and danger as light greys, so a dark
  brand is unreadable; alert's warning is hard-coded amber (there is no `--warning` token);
  globals.css sets no `color-scheme`.
- **Words:** fixed English in picker, search-select, place-inputs, command, sidebar and the native
  list and sheet; the command palette's create commands name person, organisation and task in
  every product.
- **Pictures that change on their own:** sidebar's skeleton uses `Math.random`, place-inputs reads
  today's date for time-zone offsets, the calendar uses the browser's zone and `new Date()`.
- **Hand-written patterns that need a part:** 112 section headings, 34 key–value lists, 27
  hand-built confirms and 3 `window.confirm`, 3 StatusBadges, 26 page headings in blocks, 8
  `<details>`, 8 search inputs, 7 avatar-and-name rows, 6 progress bars, 6 money summaries, 5
  file inputs, 4 number tiles.
- **Overlaps:** two single pickers (SearchSelect, OptionSearch), two multi pickers (Picker,
  OptionPicker), three record searches; three list-page tables; two Load more patterns; Item used
  in 12 files beside 48 hand-made lists; four record links with routes written into each.
- **Little used:** scroll-area has no users; label and empty are used only inside field and
  empty-state.
- **The lint check misses:** rows of buttons acting as a toggle group, error colour through `cn()`,
  FieldError for a failed load, links styled as rows, hand-written fieldsets, `window.confirm`,
  file inputs, and native blocks and previews altogether.

## Decided by the owner (2026-12-02)

1. **Its own dev server,** `apps/workbench`, built only for looking at parts.
2. **All three layers from the start:** web primitives, native base and the app's generic parts. A
   change to a primitive shows in every app part built on it.
3. **A grid:** each scenario in a row, every width side by side; 390, 768 and 1280, and a narrow
   container inside a desktop page.
4. **Looks:** light and dark; the app's look and the client template's look; a dark brand for
   native.
5. **A fingerprint per part,** committed, so a change marks it stale.
6. **Two records per part,** both tied to its fingerprint. *Standards met*: a checklist the agent
   records, no approval needed, reset by any change. *Approved*: the owner has looked and it is
   right; one approval covers the whole part and all its scenarios.
7. **The agent writes an approval only on the owner's word,** in any words ("yep", "approve them
   all").
8. **Drift:** when a change leaves every picture of every scenario, width and look pixel-identical
   to the approved ones, the part is approved automatically.
9. **Pictures are drawn in a pinned Playwright container,** the same locally and in CI. A pixel
   hash per picture is committed; the approved version is drawn from its commit when he wants it
   side by side.
10. **Standards are one list in the workbench,** drawn from ui-rules and screen-standards, each item
    measured in the browser or judged by the agent, with rules by category (a primitive is not
    held to an app part's rules).
11. **CI:** a stale or unapproved part warns. A standard a part met and no longer meets fails; a
    standard not met yet warns.
12. **Release gate:** once this stage is done (every part reviewed and approved once), a release is
    refused while any part is unapproved or failing a standard. Until then the release lists what
    is outstanding.
13. **Comments are built into the workbench and work like kim:** pinned to an element, recording
    the part, scenario, width and look; threads with replies, resolve and reopen; stored in files
    committed to the repo (`apps/workbench/review/<part>.json`), resolved threads cleared when the
    part is approved; a `wait` command; Claude Code hooks that deliver new comments, holding a
    session only while it has a review open.
14. **Stage 88,** spec then build.
15. **Every fix from the stock take,** and **every missing part** it named (thirteen), the
    overlaps and little-used proposals as written, and the lint check tightened as each fix lands.

## The design

### The workbench

`apps/workbench` is a Vite app with its own dev server: `pnpm workbench` starts it on a port
derived from the worktree's path (so two worktrees never collide) and prints the address.

- **The sidebar** lists every part by layer (web primitives, native base, app parts), each with its
  state: *approved*, *stale*, *new* (never approved), *failing* (a measured standard not met), and
  the count of open comment threads. Filters: all, stale, new, failing, has comments. A search box.
- **The part page** draws the part's scenarios as a grid: a row per scenario, a column per width
  (390, 768, 1280, and a 320px container inside a 1280 page). A wide part (DataTable, the
  calendar) is scaled down to fit its column, with a click opening one frame at full size. Each
  frame is an iframe at its true width, so media queries and container queries apply as on a real
  screen, and the touch pointer is emulated at 390 and 768 (`pointer: coarse`).
- **The toolbar:** light or dark; the app's look or the client template's look (web parts); a
  light or dark brand (native parts); show the approved version beside each frame (drawn from the
  approval's commit, below); the part's standards checklist; its records.
- **Stable by construction:** the clock is fixed as `apps/screens` fixes it (Monday 2 March 2026,
  09:30, in its time zone), `Math.random` is seeded, fonts are bundled, and animations and
  transitions are off in pictures (`prefers-reduced-motion`, and a stylesheet that zeroes them).

### Parts and scenarios

A part is in the workbench when it has a scenarios file:
`apps/workbench/scenarios/<layer>/<part>.tsx`, with `<layer>` `ui`, `native` or `app`.

```tsx
import { Button } from "@composable-os/ui/components/button";
import { definePart } from "../../src/part.ts";

export default definePart({
  name: "button",
  source: "packages/ui/src/components/button.tsx",
  category: "primitive", // primitive | native | app
  serves: [],            // an app part's screen kinds: library, editor, day, record, setup
  notApplicable: { "touch-target": "…the reason…" },
  scenarios: {
    default: () => <Button>Save</Button>,
    disabled: () => <Button disabled>Save</Button>,
    busy: () => <Button busy>Saving</Button>,
    "long label": () => <Button>Send the renewal reminder to every member now</Button>,
  },
});
```

- **Every primitive and native part must have one.** `pnpm workbench check` names any file in
  `packages/ui/src/components/` or `blocks/native-base/` without a scenarios file. App parts are
  the ones with a scenarios file; the list in "What exists today" is the starting set.
- **Scenarios cover what can go wrong,** not only the happy state: each part's scenarios include
  at least the stock take's list for it (empty, one, many, very long text, disabled, invalid,
  busy, loading, error, no permission, as they apply).
- **Shared dummy data** lives in `apps/workbench/fixtures/` (people with long and short names,
  money, dates, 6,000 rows from a seeded generator) and is part of every fingerprint that imports
  it.
- **`apps/screens` keeps drawing blocks** for the docs. Its `ui-*` previews draw the workbench's
  `default` scenario for the part, so there is one source.

### Drawing the app's parts

App parts reach the router's `/_app` context and call operations through a server function. The
workbench mounts them inside:

- a QueryClient with `retry: false`, seeded or forced per scenario (pending forever, rejected,
  answered);
- a TanStack memory router whose tree has an `_app` layout route with the app's context
  (`principal`, `user`, `isAdmin`, `packRole`, `navPermissions`, `signOutUrl`); links are inert;
- the operations server function (`#/server/call-operation`) replaced through a Vite alias by a
  fake that answers per operation name from the scenario, typed by each operation's output, as
  `apps/screens/src/fake.ts` does. A call the scenario does not answer fails the frame, naming it;
- TooltipProvider, SidebarProvider, ThemeProvider, a Toaster, and `ScrollElementContext` with a
  fixed-height parent for parts that fill theirs.

A generic part that cannot be drawn this way is a part to fix (step 2 records which), not a reason
for a scenario to reach into the app.

### Native parts

Native parts are drawn through react-native-web in the same workbench, on a 390 × 844 phone frame,
under a light brand and a dark one (two brands in `apps/workbench/fixtures/brands.ts`).

### Comments

Comments work as kim's do, kept in files.

- **Pinning.** In any frame, the owner clicks *Comment* and then an element. The comment records
  the part, scenario, width, look and the element (its `data-name` if it has one, else its role and
  text, and a selector), and where in the frame he clicked. A comment on the part as a whole has no
  element.
- **Threads.** The agent replies in the thread. A thread is *open*, *resolved* (by the agent, with
  what it changed) or *reopened* (by the owner). The owner can also reply.
- **Files.** One file per part, `apps/workbench/review/<part>.json`, committed, so a session in
  another worktree sees the comments on its branch. Resolved threads are cleared when the part is
  approved; the approval's note says what changed.
- **Live.** The dev server writes the file and pushes the change to every open workbench page; the
  owner sees a reply without reloading.
- **The commands** (`pnpm workbench <command>`, from `apps/workbench/bin/workbench.mjs`):
  - `review start [--part …]` opens a review for this agent session in this worktree, prints the
    workbench's address, and marks the session as reviewing (`.workbench/review.json`, gitignored,
    holding the session id from the hook input).
  - `review stop` ends it.
  - `wait` returns, as one JSON batch, every comment and reopen since the last batch, with each
    comment's part, scenario, width, look and element. It returns when the owner pauses (15
    seconds by default) or when nothing arrives before its timeout.
  - `reply <thread> <text>`, `resolve <thread> <text>`.
- **Hooks,** in the project's `.claude/settings.json`, call `node apps/workbench/bin/workbench.mjs
  hook <event>`:
  - after each tool call and when the owner types, new comments are added to the session's context;
  - when the session's turn ends, the Stop hook waits for comments (as kim's does, with a re-wake)
    **only while that session has a review open in that worktree**. Every other session is never
    held.

### Records

One file per part, `apps/workbench/records/<part>.json`:

```json
{
  "fingerprint": "3f9c…",
  "standards": {
    "fingerprint": "3f9c…",
    "checkedAt": "2026-12-05",
    "items": { "touch-target": "met", "no-sideways-scroll": "met", "error-says-how-to-fix": { "state": "not met", "note": "…" } }
  },
  "approval": {
    "fingerprint": "3f9c…",
    "by": "owner",
    "at": "2026-12-05",
    "commit": "1a2b3c4",
    "note": "Long labels wrap; busy state added.",
    "pictures": { "busy/390/light-app": "9e41…", "…": "…" }
  }
}
```

- **The fingerprint** hashes the part's own file; every local file it imports, followed through the
  import graph (so a change to `button` reaches every part that uses it); the theme CSS
  (`packages/ui/src/styles/globals.css` and `templates/client/apps/web/src/styles.css`, or the
  native theme and brands); its scenarios file and the fixtures it imports; the workbench's
  harness; and `name@version` of each third-party package it imports, read from the lockfile. It
  reuses `apps/screens`' hashing (line endings ignored).
- **States.** *new*: no approval. *approved*: the approval's fingerprint is the current one.
  *stale*: it is not. *failing*: a measured standard is not met at the current fingerprint.
- **Approval.** `by` is `owner` when the owner said so; the agent writes it only then, and says in
  the commit message what the owner said. `by` is `auto` when drift approved it (below).

### Standards

One checklist, `apps/workbench/standards.ts`, each item with an id, the rule it comes from
(`U10`, `D4`, `E2`…), the categories and screen kinds it applies to, and how it is checked.

- **Measured** in the container, on every scenario, width and look:
  - *touch-target*: every interactive element is at least 44 × 44 with a coarse pointer (390, 768).
  - *no-sideways-scroll*: the frame does not scroll sideways at 390 or in the narrow container
    (a table or grid may scroll inside its own scroller).
  - *accessible*: no serious or critical axe-core violations, contrast included, in light and dark.
  - *stable*: drawing the frame twice gives the same pixels.
  - *no-console-errors*.
- **Read from the code** (static): *tokens-only* (no colour literal in a part), *own-words*
  (no fixed English text or label in a part; words come from message files, step 14), and the lint
  check's existing refusals.
- **Judged** by the agent, recorded with a note: the screen-standards and ui-rules items a machine
  cannot settle (an error says how to fix it, an empty state offers the action that fills it, a
  required field is marked, a long list is searchable). Which ones apply follows the category and,
  for an app part, the screen kinds it serves.
- A part may mark an item as not applying, with the reason, in its scenarios file.
- `pnpm workbench standards <part>` measures, writes the measured and static results into the
  record, and lists the judged items for the agent to record (`pnpm workbench standards <part>
  --set <item>=met|"not met: …"`). The agent records these without asking; a change to the part
  resets them.

### Pictures and drift

- `pnpm workbench shoot [<part>…]` draws every scenario × width × look of the stale parts (or those
  named) in a pinned Playwright container (`mcr.microsoft.com/playwright`, the version pinned to
  the repo's `@playwright/test`), so a picture made on a Mac matches one made in CI. It measures
  the standards in the same pass.
- **A pixel hash** is the SHA-256 of the decoded RGBA pixels and the size, not of the PNG file, so
  encoder differences do not count.
- **Drift.** For a stale part whose new pictures all hash the same as its approval's, `shoot`
  writes a new approval: `by: "auto"`, the new fingerprint, the same pictures, and a note naming
  the change. A part whose scenarios changed is never approved this way (new or removed scenarios
  change the picture set).
- **Side by side.** *Show approved* checks out the approval's `commit` in a temporary git worktree,
  draws the same frames there (its own workbench, on another port), and shows them beside the
  current ones. No pictures are stored.
- Pictures are not committed. The container keeps a cache outside the repo.

### The check and CI

`pnpm workbench check`:

- lists parts that are new, stale, failing, have open comments, or lack a scenarios file;
- **warns** for stale and unapproved parts and for standards not met yet;
- **fails** when a part's record says a standard was met and the part now fails it. In CI this
  needs a measurement: CI runs `shoot` for the parts whose fingerprint differs from their record,
  in the same container;
- **fails** when a record's pixel hashes do not match what CI draws for that fingerprint, so an
  approval written by hand cannot pass for a real one;
- runs in the Lint job, with the container step in a job of its own that runs only when a part's
  fingerprint changed.

### The release gate

`release.yml` runs `pnpm workbench check --release` before it publishes. Until this stage's last
step it lists the outstanding parts in the release's summary and passes. The last step sets
`enforce: true` in `apps/workbench/gate.json`; from then on any part that is new, stale or failing
refuses the release, naming the parts.

### The fixes and the new parts

The fixes and new parts are build steps 7 to 14. Each fixes the part in `packages/ui`,
`blocks/native-base` or `apps/app`, adds or extends its scenarios, moves the screens that
hand-wrote the pattern onto the part, and adds the refusal to `scripts/check-shared-parts.mjs` so
the pattern cannot come back. A step that changes a block runs `pnpm --filter
@composable-os/screens shoot` and commits the pictures; one that changes the base layer runs `node
blocks/web-base.mjs`.

- **The new parts** (all in `packages/ui`, added to the base layer where blocks need them):
  SectionHeader, DescriptionList, ConfirmDialog (on AlertDialog, with a busy action), Badge tones
  (`info`, `success`, `warning`, `danger`, with a `--warning` token), ErrorState (moved from the app,
  with words that say how to fix), PageHeader (for blocks; PageLayout stays the app's frame),
  Collapsible, SearchInput, PersonAvatar, Progress, LineItems (money rows and a total, through the
  display helpers), FileDrop and Stat.
- **The base layer** gains dialog, popover, command, search-select, dropdown-menu, avatar and
  tooltip, so a block can pick from a long list and confirm without `window.confirm`.
- **The overlaps:** SearchSelect and Picker gain OptionPicker's extras (checkboxes, Add, an async
  search source) and the app's option pickers and record pickers are rebuilt on them; DataTable for
  list pages (orders, subscriptions, offers, the record tabs' table); Item for list rows;
  LoadMoreSentinel for paging; one RecordLink over `recordHref`; scroll-area deleted; label and
  empty kept as internal parts, off the README's list and out of the base layer.
- **Words:** shared parts take every word from a message file (stage 86 Part H) with neutral
  defaults; the command palette's create commands come from the product's objects.

## Out of scope

- **Redesigning screens.** This stage makes the parts right; a screen moves onto a part only where
  it hand-wrote that part's pattern. How each screen kind looks is the owner's separate rework.
- **Visual review of blocks** as whole screens. `apps/screens` keeps drawing them for the docs.
- **Other languages.** Words come from message files; a second language is stage 86's.
- **Storybook** or any other component catalogue.

## Acceptance criteria

1. `pnpm workbench` starts the workbench on a port of its own per worktree; every web primitive,
   native part and listed app part is in the sidebar with its state.
2. Each part's scenarios are drawn at 390, 768, 1280 and a narrow container, in light and dark,
   in both looks (web) or both brands (native), with the touch pointer at 390 and 768.
3. A scenario that calls an operation it does not answer, or throws, shows the failure in its frame
   naming the cause.
4. Drawing any frame twice gives the same pixels (fixed clock, seeded random, no animation).
5. The owner pins a comment in a frame; an agent session with a review open receives it after its
   next tool call or at the end of its turn, with the part, scenario, width, look and element; the
   reply appears in the workbench without a reload; a session without a review open is never held.
6. Comments, records and standards are files in the repo; two PRs that touch different parts never
   conflict on them.
7. Changing a primitive makes it and every part that imports it stale; changing nothing a part
   imports leaves it approved.
8. `pnpm workbench shoot` in the container gives the same pixel hashes on macOS and in CI.
9. A change that leaves every picture identical is approved automatically with `by: "auto"`; one
   that changes a pixel leaves the part stale, and *Show approved* draws the approved version
   beside it.
10. CI warns for stale, new and not-yet-met; fails when a met standard regresses or a record's
    pixel hashes don't match what CI draws.
11. The release lists outstanding parts until the gate is enforced, then refuses while any part is
    new, stale or failing.
12. Every fix and new part in steps 7 to 14 is in, each with its scenarios, its screens moved onto
    it, and the lint refusal that keeps them there.
13. At the stage's end every part is approved by the owner (or by drift from his approval) and meets
    every standard that applies to it, and the gate is enforced.

## Dependencies

- **Stage 86 step 1** (message files and the glossary) before step 14, the words.
- **Docker** (or another runtime for the container) on the machine that runs `shoot`; CI already has
  it. On the owner's Mac it is installed but was not running on 2026-12-02.
- Nothing else waits: the parts exist, and `apps/screens` already has the fake and the hashing.

## Migrations and numbers

Block **CT** in [`parallel-work.md`](../parallel-work.md): migrations 1770 to 1789, ADRs 1110 to
1119. ADR 1110 is written (the owner's decisions and this spec's). This stage adds no migration;
a step that needs an ADR takes the next number from the block.

## Suggested build order

| # | Step | Where |
| --- | --- | --- |
| 1 | The workbench, with web primitives and native base | `apps/workbench` (server, sidebar, grid, looks, widths, fixed clock, RN-web), scenarios for the 37 primitives and 8 native parts, `apps/screens`' `ui-*` previews on the default scenario, `CONTEXT.md` |
| 2 | The app's parts in the workbench | the harness (QueryClient, the operations fake by Vite alias, the memory router with `_app`), scenarios for the app's generic parts |
| 3 | Comments and hooks | `apps/workbench` (pinning, threads, live updates), `bin/workbench.mjs` (`review`, `wait`, `reply`, `resolve`, `hook`), `.claude/settings.json` |
| 4 | Records and the check | fingerprints, `records/<part>.json`, `pnpm workbench check` in CI (warn), `AGENTS.md` (approvals only on the owner's word) |
| 5 | Pictures, measured standards and drift | the container, `shoot`, pixel hashes, `standards.ts` and `standards`, auto-approval, *Show approved*, CI's measuring job (fail on regression and on a hash mismatch) |
| 6 | The release gate | `release.yml`, `gate.json` |
| 7 | The primitives fixed | touch targets, scrolling dialogs and sheets, button busy, Field's required marker and linked error, tables and tabs at 390, Alert's role and `--warning`, picker (no silent cut, long labels, `id`, disabled, invalid), `color-scheme`, the random and date in sidebar and place-inputs; lint |
| 8 | New parts, first six | SectionHeader, DescriptionList, ConfirmDialog, Badge tones, ErrorState in ui, PageHeader; the base layer's missing parts; screens moved; lint |
| 9 | New parts, the other seven | Collapsible, SearchInput, PersonAvatar, Progress, LineItems, FileDrop, Stat; screens moved; lint |
| 10 | The overlaps | pickers, DataTable for list pages, Item rows, LoadMoreSentinel, RecordLink, scroll-area, label and empty; lint |
| 11 | Honest states | a failed load is never drawn as empty, no ids, codes or raw error text, empty states with their action, in the app's parts and the blocks |
| 12 | Lists on a phone | DataTable's phone layout and row tap, calendar, board, gallery, RecordLayout's side panel on phone |
| 13 | Native | the dark theme's tokens, Row's 44px, Sheet's close, safe area, scroll and keyboard, TabBar's safe area, pressed feedback, Field's error announced |
| 14 | Words | shared parts' words from message files; the command palette's create commands from the product |
| 15 | Every part approved, the gate on | the last review round, `gate.json` enforced, `packages/ui/README.md`, `CONTRIBUTING.md`, `docs/architecture.md` |

Step 1 first, then steps 2, 3 and 4 beside one another. The owner can start reviewing once steps 1
and 3 are in; the app's parts join when step 2 is. Step 5 after step 4, step 6 after step 5. Steps
7 to 13 beside one another once step 1 is in (step 11 also needs steps 2 and 8, steps 10 and 12
step 2). Step 14 once stage 86 step 1 is in. Step 15 last.

## Decided by this spec, open to override

- **A record file per part, not one `approvals.json`.** The interview said `approvals.json`; one
  file every PR edits is what CONTRIBUTING's "Working in parallel" forbids. One file per part
  keeps two PRs on different parts apart, and holds the standards beside the approval.
- **Scenarios live in the workbench** (`apps/workbench/scenarios/`), not beside each component, so
  `packages/ui` stays what client apps copy.
- **A part is in the workbench when it has a scenarios file;** the check requires one for every
  primitive and native part, and app parts are added by writing theirs.
- **Iframes at true width,** so media and container queries behave as on a device; scaled to fit
  the grid, opened full size on click.
- **The narrow container is 320px inside a 1280 page.**
- **Pixel hashes are of decoded pixels,** not PNG bytes.
- **CI checks a record's pixel hashes** against its own drawing, so an approval cannot be written by
  hand to pass.
- **A part whose scenarios changed is never auto-approved.**
- **The workbench's port is derived from the worktree path,** and `.workbench/` is gitignored.
- **The Stop hook holds only the session that opened the review,** identified by the hook's session
  id, as kim's does.
- **The thirteen new parts come in two steps** of six and seven, the six most used first.
- **`apps/screens` stays the docs' picture maker;** it does not move into the workbench.

## Risks

- **The container on a Mac is slow** for thousands of frames. `shoot` draws only stale parts by
  default and runs frames in parallel; a full run is for CI and the gate.
- **App parts may resist isolation** (module-level state in ObjectViews, server functions called
  directly in record-actions). Step 2 records each one; fixing it is part of step 10 or 11.
- **Drift is strict:** a font or browser upgrade changes every pixel and makes every part stale at
  once. Upgrading the pinned container is then a deliberate PR, reviewed in the workbench.
- **Agents may be tempted to approve.** The rule is in `AGENTS.md`, the commit names the owner's
  words, and CI's hash check catches an approval whose pictures were never drawn.

## Status

Spec agreed (2026-12-03). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — in progress — branch `timoconnellaus/generic-components-quality-stocktake` — The workbench, with web primitives and native base:
  `apps/workbench` (`pnpm workbench start`, a port from the worktree's path), the sidebar, the grid
  of scenarios × widths, the looks (app light and dark, the client template; native light and dark
  brands), the fixed clock, react-native-web, scenarios for every file in
  `packages/ui/src/components` and `blocks/native-base`, and `pnpm workbench verify` (every
  scenario drawn headless). Left: the narrow frame is a 320px frame, not a 320px container inside
  a 1280 page; the coarse pointer is not emulated at 390 and 768; `Math.random` is not seeded;
  `apps/screens`' `ui-*` previews do not yet draw the default scenario

- **Step 2** — in progress — branch `timoconnellaus/generic-components-quality-stocktake` — The app's parts in the workbench: the operations fake by Vite
  alias (`src/fake/call-operation.ts`, `pending()` and `OperationError`), the memory router with
  `_app`'s context, `Act` for states reached by a person's steps, and scenarios for 27 of the
  app's generic parts

- **Step 3** — in progress — branch `timoconnellaus/generic-components-quality-stocktake` — Comments and hooks: comments pinned to an element of a frame,
  threads in `review/<part>.json`, live updates over Vite's socket, `review start | stop`, `wait`,
  `seen`, `fixed`, `reply`, `say`, and the hooks in `.claude/settings.json` that hold only the
  session with the review open. Differs from the spec: a thread goes open → seen → fixed →
  closed (the agent marks it fixed, only the owner closes or reopens), in place of resolve

- **Step 4** — not built — needs: step 1 — Records and the check. In with step 1: the fingerprint
  (`server/store.mjs`), `records/<part>.json` holding the owner's approval, `pnpm workbench status`
  and `approve --words`. Left: standards in the record, `pnpm workbench check` in CI, the AGENTS.md
  rule

- **Step 5** — not built — needs: step 4 — Pictures, measured standards and drift. Each frame
  already measures sideways scroll, tap targets under 44px, WCAG contrast and console errors
  (`src/frame/checks.ts`) and shows them beside it; nothing is recorded

- **Step 6** — not built — needs: step 5 — The release gate

- **Step 7** — not built — needs: step 1 — The primitives fixed. In with step 1: Button's `busy`
  (six hand-made spinners moved onto it) and Picker rebuilt (one line, a list with search and
  checks, a sheet on a phone, `id`, disabled, invalid, no silent cut, its words as props)

- **Step 8** — not built — needs: step 1 — New parts, first six. In with step 1: the base layer
  gains command, dialog, popover, sheet and `use-mobile` (the picker needs them)

- **Step 9** — not built — needs: step 1 — New parts, the other seven

- **Step 10** — not built — needs: step 2 — The overlaps

- **Step 11** — not built — needs: step 2, step 8 — Honest states

- **Step 12** — not built — needs: step 2 — Lists on a phone

- **Step 13** — not built — needs: step 1 — Native. In with step 1: the dark set of theme
  colours for a dark brand, every pair the blocks draw checked for contrast
  (`blocks/native-base/contrast.ts` and its test), and TabBar with icons, a count and a bottom
  inset

- **Step 14** — not built — needs: step 1, stage 86 step 1 — Words

- **Step 15** — not built — needs: step 3, step 5, step 6, step 7, step 8, step 9, step 10, step
  11, step 12, step 13, step 14 — Every part approved, the gate on

Asked for by the owner in his first review (2026-12-02) and built with step 1, outside the steps:
DateInput, PhoneInput and EmailInput in `packages/ui` (not yet in the base layer), and
`weekdayName` in the display helpers.

## Questions for the owner

None open. The owner agreed the spec on 2026-12-03, the record file per part with it.
