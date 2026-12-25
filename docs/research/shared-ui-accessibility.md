# Shared UI accessibility: what was checked, fixed and left

22 December 2026, branch `cloud/shared-ui-accessibility`. The shared parts in `packages/ui`
against U23 (WCAG 2.2 AA). Form fields (`input`, `textarea`, `select`, `checkbox`, `radio-group`,
`switch`, `field`, `label`, `picker`, `search-select`, `place-inputs`) were left alone.

**Note, 2026-12-23:** FigCraft and the generator are gone (ADR 1830). The parts the check reads and
what is meant are in `design/parts.json`, items 1 and 4 of "Left for the Mac" no longer apply, and a
finding in a generated screen is now fixed in the screen's own file.

## How it was checked

`node design/tools/parts-a11y.mjs` draws every variant of every linked part on the parts page
and reads it with axe-core: 767 variants, in the light theme and with `--dark`. The hand-written
parts were also read for what axe cannot see: focus rings, what is pressed by keyboard, motion.

Contrast, target sizes and focus rings came back clean in both themes. The charts already say
their figures in words.

## Fixed on this branch

| What | Where |
| --- | --- |
| Motion did not stop for a person who asks for less of it | `packages/ui/src/styles/globals.css` (the staff app and every app on the shared theme) |
| A table wider than its place could not be scrolled by keyboard in every browser; the same for a scroll area | `hooks/use-scroll-focus.ts`, `table.tsx`, `scroll-area.tsx` |
| An option card's radio or checkbox had no name (the jobs booking and move screens: "radio button, not checked") | `OptionCard` is a `<label>`: the generator takes `label` in a link's Semantics |
| The select-all checkbox of `DataTable` and the checkbox on a `Photo` could not be named | both take `checkboxProps` |
| "Close" and "Toggle Sidebar" were English whatever the product's words | `closeLabel` on `DialogContent` and `SheetContent`, `label` on `SidebarTrigger` |
| A select in a setting's sentence could not be named: its props go on the `Select`, which has no element | the generator gives the trigger `aria-label` and `aria-labelledby` from those props; rostering's settings name each select by its sentence |

## Left for the Mac

1. **Load three links' notes into the library.** `design/figcraft.connect.json` now says
   `Semantics: root=label` for OptionCard and `Semantics: Checkbox=props` for Photo and
   DataTable. FigCraft does not run here, so `design/library.figcraft` does not hold them yet. An
   export from the library before they are loaded would drop them, and `gen.mjs --check` would
   then fail on those three parts.
2. **The client template's motion rule.** `templates/client/apps/web/src/styles.css` should take
   the same `prefers-reduced-motion` rule as `globals.css`. Every screen picture's fingerprint
   covers that file, so adding it makes all 202 pictures stale. It was left out here to keep the
   pictures other branches redraw from colliding; add it when the pictures are next redrawn.
3. **Screen pictures.** The 50 pictures the changed parts made stale were redrawn here, on an
   older Chromium build than the repository pins (1243, not 1248). They are the same size and
   differ by 1 to 2% of their pixels, the edges of letters. Redraw them on the Mac if that matters:
   `pnpm --filter @composable-os/screens shoot`.
4. **The library's components.** `closeLabel`, `label` and `checkboxProps` are props a picture
   does not show; no variant changes.

## Found and not fixed

**Note, 2026-12-24:** all of these are fixed but the last ("Not looked at"), with the phone parts'
own: `design/known-faults.json` holds none. A `DetailItem` on its own is now a list of one, and a run
of them goes in a `DetailList`.

Each is in the check's output today (92 findings in 15 parts; the 125 that come from drawing a
part alone are recorded in `design/parts-checks.json`).

- **A term and its value outside a list.** `DetailItem` writes `<dt>` and `<dd>` and leaves the
  `<dl>` to the screen. The app's record page gives one; the generated screens that place it
  (programs' coach client, jobs' work orders) do not. The screen generator should wrap a run of
  DetailItems in a `<dl>`. Both screens are outside this piece.
- **Samples that give a control no name:** DataTableRow, TaskList, TaskBucket, TodaySection,
  ListToolbar, SidePanel (`closeLabel`), SettingSentence, Photo and DataTable in `apps/screens/parts`. The parts
  take a name; the samples do not pass one. Check the screens that place them pass one too.
- **`AppSidebar` and the shell:** the sample puts menu items (`<li>`) straight in the menu slot,
  with no `SidebarMenu` (`<ul>`) round them. Check the app's own sidebar.
- **`WeekHeader`** (rostering's block): a button with no name. A pack screen, piece 14's.
- **Not looked at:** the order of focus on whole screens, what a screen reader says when a list
  changes, and the phone parts on a device (`--native` reads them through react-native-web only).

## Lint and tests

On this machine, with a local Postgres: `pnpm lint`, `pnpm typecheck` (64 of 64) and
`pnpm test:design-gen` (229 of 229) passed. `packages/ui` has no unit tests of its own; the parts
are held by the checks in `design/tools`.
