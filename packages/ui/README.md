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
| `input`, `textarea` | `<input>`, `<textarea>` |
| `date-time-picker` (ours: `DatePicker`, `TimePicker`, `DateTimePicker`, `DateRangePicker`, `DateTimeRangePicker` with "All day") | `<input type="date">`, `type="time"`, `type="datetime-local"`: the browser's dd/mm/yyyy and --:-- boxes |
| `popover` | a floating panel placed by hand |
| `checkbox`, `radio-group`, `switch` | `<input type="checkbox">`, `<input type="radio">` |
| `button` (`variant="link"`, `ghost`, `size="icon"`) | `<button>` |
| `table` (`scroll={false}`, ours, in a scroller of its own) | `<table>` |
| `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) | a label, its control and its error line in a `div` |
| `toggle-group` (`type="single"` or `"multiple"`), `toggle` | a row of buttons whose variant follows what is chosen |
| `alert` (`variant="destructive"`, or `"warning"`, ours) | a bordered `role="alert"` box: a refusal or a notice with actions |
| `picker` (ours: several from a list of any length; a search beyond seven, U5) | a wall of toggling buttons |
| `item` (`ItemButton`, ours, for a row that is pressed; `asChild` for a link) | a bordered `<li>` or a `<button>` row |
| `empty` (`Empty`, `EmptyHeader`, `EmptyMedia`, `EmptyTitle`, `EmptyDescription`, `EmptyContent`) | a hand-built empty panel |
| `empty-state` (ours, on `empty`: `title`, `description`, `icon`, and the first step: `action`, or `noFirstStep` naming why there is none — `nothing-matched`, `customers-fill-it`, `made-elsewhere`, `someone-else-adds`, `all-done` — with a `description` saying what fills it; U7, U34.6, L6) | a "No … yet" line |
| `button` `size="inline"` (ours) | a `<button>` styled as words in a sentence ("Try again") |
| `badge`, `tabs`, `alert-dialog`, `skeleton`, `separator`, `card`, `label` | their hand-rolled versions |

These components are also the web base layer a client app copies (`blocks/ui-*`, ADR 0424):
`node blocks/web-base.mjs` writes them from this folder, and `pnpm lint` fails when they differ.
A block needs a component that is not there yet: add it here (or take it from shadcn), name it in
`COMPONENTS` in `blocks/web-base.mjs`, run the generator, and add its preview
(`apps/screens/previews/ui-<name>.tsx`). Never write a component in `blocks/ui-*`, and never
hand-write in a screen an element one of these holds.

Money, dates and clock times are written with the display helpers (`formatMinor`, `formatDay`,
`formatClock` and the rest, `packages/sdk/src/display.ts`, from `@composable-os/client`), never a
formatter of the screen's own: `pnpm lint` refuses one (`scripts/check-display.mjs`).

Times are the business's (ADR 1083). A page says its zone once (`setDisplayZone`, which the staff
app does from the session) and every helper reads it when a call names none, so a screen passes a
zone only for a record that has its own. A day and a time are picked with `date-time-picker` and
read in words ("Wed 2 Dec, 6:00 pm"); a moment comes back as an ISO instant, worked out in the
page's zone. No screen names a zone, reads the device's clock (`getHours()`) or slices a day off
`toISOString()`: the same check refuses each. A base-layer component may import
`@composable-os/client` (a client app has it), and nothing else of ours.

The hooks a block may use are `src/hooks` (`useForgetOnLeave`: forget what was typed or shown when
the page is left), written to one block, `ui-hooks`, from `HOOKS` in `blocks/web-base.mjs`.

