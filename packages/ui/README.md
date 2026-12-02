# @composable-os/ui

Shared [shadcn/ui](https://ui.shadcn.com) components (new-york style, neutral palette) and the
Tailwind v4 theme for every app UI. The list views (table, board, calendar, gallery) are the app's,
in `apps/app/src/components/views/` (ADR 1051).

Add a component from this directory with `pnpm dlx shadcn@latest add <name>`; `components.json`
points the generated imports at `@composable-os/ui/*`. Check the generated imports: the CLI can resolve the
`cn` helper to a bare `"cn"` package; it must be `@composable-os/ui/lib/utils`.

Import components as `@composable-os/ui/components/<name>` and the theme as `@composable-os/ui/globals.css`.

## The blocks' base layer

What a screen is built from, and the hand-written element each replaces:

| Part | In place of |
| --- | --- |
| `select` (`none="…"` for no choice) | `<select>` |
| `input`, `textarea` | `<input>`, `<input type="date">`, `<textarea>` |
| `checkbox`, `radio-group`, `switch` | `<input type="checkbox">`, `<input type="radio">` |
| `button` (`variant="link"`, `ghost`, `size="icon"`) | `<button>` |
| `table` (`scroll={false}`, ours, in a scroller of its own) | `<table>` |
| `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) | a label, its control and its error line in a `div` |
| `toggle-group` (`type="single"` or `"multiple"`), `toggle` | a row of buttons whose variant follows what is chosen |
| `alert` (`variant="destructive"`, or `"warning"`, ours) | a bordered `role="alert"` box: a refusal or a notice with actions |
| `picker` (ours: several from a list of any length; a search beyond seven, U5) | a wall of toggling buttons |
| `item` (`ItemButton`, ours, for a row that is pressed; `asChild` for a link) | a bordered `<li>` or a `<button>` row |
| `empty` (`Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent`) | a hand-built empty panel |
| `empty-state` (ours, on `empty`: `title`, `description`, `icon`, `action`) | a "No … yet" line |
| `button` `size="inline"` (ours) | a `<button>` styled as words in a sentence ("Try again") |
| `badge`, `tabs`, `alert-dialog`, `skeleton`, `separator`, `card`, `label` | their hand-rolled versions |
| `row-action` (ours: `RowAction`, `useHeldAction`, `useHeldActions`; stage 86 Part F, U20, U30) | a row's own button that does the item's common action, its undo and its refusal line |
| `item-sheet` (ours: `ItemSheet`, a 420px side sheet or a phone's bottom sheet, expanded to two thirds with the item's sections as tabs) | a dialog or page opened for one action on an item |
| `queue` (ours: `Queue`, `QueueRows`, `QueueRow`, `QueueSwitch`, `QueueMore`; the "queue" pattern, D1 to D4) | a hand-built card of waiting rows: its count and order, each row's lines and its action, struck through while held, Waiting or Done, "N more" |
| `library` (ours: `LibraryToolbar`, `LibrarySearch`, `LibraryFilter`, `LibraryRows`, `LibraryRow`, `LibraryGrid`, `LibraryTile`; the "library" and "catalogue" patterns, L1 to L3) | a hand-built search field, filter chips with counts, rows with a thumbnail, or a grid of picture tiles |
| `work-row` (ours: `WorkList`, `WorkGroup`, `WorkRow`, `WorkSummary`, `WorkFlag`; stage 86 step 2) | a day's-work row: two lines, a quiet figure, the action at its end; a headed group ("Now", "Next", "Earlier"); the line over a queue |
| `tick` (ours: `Tick`, a round 44px tick that takes itself back) | a roll's check-in button, a checklist step's box |
| `week-calendar` (ours: `WeekCalendar`, seven columns on a laptop, a day strip and rows on a phone) | a hand-built week grid for scheduled things |
| `thumbs` (ours: `Thumbs`) | a row's small pictures with "+N" |
| `sheet`, `dropdown-menu`, `sonner` (`Toaster`: a client app mounts one for a row action's "Undo") | their hand-rolled versions |

These components are also the web base layer a client app copies (`blocks/ui-*`, ADR 0424):
`node blocks/web-base.mjs` writes them from this folder, and `pnpm lint` fails when they differ.
A block needs a component that is not there yet: add it here (or take it from shadcn), name it in
`COMPONENTS` in `blocks/web-base.mjs`, run the generator, and add its preview
(`apps/screens/previews/ui-<name>.tsx`). Never write a component in `blocks/ui-*`, and never
hand-write in a screen an element one of these holds.

Money, dates and clock times are written with the display helpers (`formatMinor`, `formatDay`,
`formatClock` and the rest, `packages/sdk/src/display.ts`, from `@composable-os/client`), never a
formatter of the screen's own: `pnpm lint` refuses one (`scripts/check-display.mjs`).

The hooks a block may use are `src/hooks` (`useForgetOnLeave`: forget what was typed or shown when
the page is left), written to one block, `ui-hooks`, from `HOOKS` in `blocks/web-base.mjs`.

## A queue and a library (stage 86 Part G)

The two list patterns a pack's own screen draws (U35), as the staff app's lists do. Both parts
hold no words and fetch nothing; what they show is worked out by the models in
`packages/sdk/src/lists.ts`, which a block imports from `@composable-os/client`.

- **A queue** (a `work` object, a held thing's ones in trouble): `queueModel(info)` and
  `queueQuery(model, "waiting" | "done", info.fields)` give `record.list` its filter and order;
  `groupQueue(rows, model)` the groups ("To pack · 2"); `actionFor(actOf(info.act), values)` and
  `sheetFor` the row's action, drawn as a `RowAction` in `QueueRow`'s `action`;
  `rowDetailFields(info)` and `daysWaited` its quiet line. `Queue` is the card with the count
  (`title`), the order (`note`), `empty` when nothing waits; `QueueSwitch` shows what is done;
  `QueueMore` ends one cut short.
- **A library** (a `library` object, a `sold` object's catalogue): `facetsOf(info)` names the
  filters, `libraryFilter(info, query, except?)` the filter each read uses, `facetCounts` a
  filter's values with their counts (from `record.groups`), `pictureField` and `thumbnailOf` the
  thumbnail. `LibraryToolbar` holds a `LibrarySearch` and a `LibraryFilter` each;
  `LibraryRows` with `LibraryRow` is the list, `LibraryGrid` with `LibraryTile` the catalogue's
  tiles; `selected` marks the one open beside it.

## An item's depths (stage 86 Part F)

An item in a list is handled in place, on a sheet, on an expanded sheet or on its page (U30).

- **In place:** `RowAction` at the row's end. `undo: { kind: "reverse", run }` makes the action at
  once and "Undo" runs the reverse move; `undo: { kind: "hold", seconds? }` (five by default) holds
  a final move with "Undo" and makes it after the seconds, or at once when the page hides
  (`visibilitychange` to hidden, `pagehide`). Held actions live in one queue for the page
  (`heldActions`), so one outlives its row; a list strikes a held row through with
  `useHeldAction(id)`. A refusal (`onAct` throws) shows under the button as a `FieldError` in the
  words `refusal(error)` gives. `more` makes it a split button. The toast is `sonner`'s: the app
  mounts its `Toaster`.
- **Sheet:** `ItemSheet` with the action's fields as children and its button as `footer`.
- **Expanded:** the same `ItemSheet` with `sections`, `expanded`/`onExpandedChange`, `expandLabel`,
  and `pageHref`/`pageLabel` (`onOpenPage` lets a router take the link).

Neither part holds a word of its own: every label comes in as a prop, from a message file (U32).

