# Shared UI accessibility: what was checked, fixed and left

22 December 2026, branch `cloud/shared-ui-accessibility`. The shared parts in `packages/ui`
against U23 (WCAG 2.2 AA). Form fields (`input`, `textarea`, `select`, `checkbox`, `radio-group`,
`switch`, `field`, `label`, `picker`, `search-select`, `place-inputs`) were left alone.

## How it was checked

`node design/tools/parts-a11y.mjs` draws every variant of every linked part on the parts page
and reads it with axe-core: 767 variants, in the light theme and with `--dark`. The hand-written
parts were also read for what axe cannot see: focus rings, what is pressed by keyboard, motion.

Contrast, target sizes and focus rings came back clean in both themes. The charts already say
their figures in words.

## Fixed on this branch

| What | Where |
| --- | --- |
| Motion did not stop for a person who asks for less of it | `packages/ui/src/styles/globals.css`, `templates/client/apps/web/src/styles.css` |
| A table wider than its place could not be scrolled by keyboard in every browser; the same for a scroll area | `hooks/use-scroll-focus.ts`, `table.tsx`, `scroll-area.tsx` |
| An option card's radio or checkbox had no name (the jobs booking and move screens: "radio button, not checked") | `OptionCard` is a `<label>`: the generator takes `label` in a link's Semantics |
| The select-all checkbox of `DataTable` and the checkbox on a `Photo` could not be named | both take `checkboxProps` |
| "Close" and "Toggle Sidebar" were English whatever the product's words | `closeLabel` on `DialogContent` and `SheetContent`, `label` on `SidebarTrigger` |

## Left for the Mac

1. **Load three links' notes into the library.** `design/figcraft.connect.json` now says
   `Semantics: root=label` for OptionCard and `Semantics: Checkbox=props` for Photo and
   DataTable. FigCraft does not run here, so `design/library.figcraft` does not hold them yet. An
   export from the library before they are loaded would drop them, and `gen.mjs --check` would
   then fail on those three parts.
2. **Screen pictures.** `pnpm --filter @composable-os/screens shoot` on the pinned Chromium: the
   changed parts and the template's stylesheet make the docs site's pictures stale. They were not
   redrawn here, where the browser is an older build and every picture would have changed.
3. **The library's components.** `closeLabel`, `label` and `checkboxProps` are props a picture
   does not show; no variant changes.

## Found and not fixed

Each is in the check's output today (92 findings in 15 parts; the 125 that come from drawing a
part alone are recorded in `design/parts-checks.json`).

- **A term and its value outside a list.** `DetailItem` writes `<dt>` and `<dd>` and leaves the
  `<dl>` to the screen. The app's record page gives one; the generated screens that place it
  (programs' coach client, jobs' work orders) do not. The screen generator should wrap a run of
  DetailItems in a `<dl>`. Both screens are outside this piece.
- **`SettingSentence`'s select cannot be named.** `selectTriggerProps` is spread on the `Select`,
  not on its trigger, so an `aria-label` goes nowhere. A generator rule: a part's `props` on a
  Select belong to its trigger. Its switch can be named through `switchProps`; the sample does not.
- **Samples that give a control no name:** DataTableRow, TaskList, TaskBucket, TodaySection,
  ListToolbar, SidePanel (`closeLabel`), Photo and DataTable in `apps/screens/parts`. The parts
  take a name; the samples do not pass one. Check the screens that place them pass one too.
- **`AppSidebar` and the shell:** the sample puts menu items (`<li>`) straight in the menu slot,
  with no `SidebarMenu` (`<ul>`) round them. Check the app's own sidebar.
- **`WeekHeader`** (rostering's block): a button with no name. A pack screen, piece 14's.
- **Not looked at:** the order of focus on whole screens, what a screen reader says when a list
  changes, and the phone parts on a device (`--native` reads them through react-native-web only).

## Running the check here

Lint and tests on this machine: `pnpm typecheck` passed (64 of 64), and 29 of `pnpm lint`'s 31
steps passed. The other two need a Postgres (`check-generated`), which this machine has none of.
`pnpm test:design-gen` passed (229 of 229).
