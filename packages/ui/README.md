# @composable-os/ui

Shared [shadcn/ui](https://ui.shadcn.com) components (new-york style, neutral palette) and the
Tailwind v4 theme for every app UI. Later it also holds the view-spec renderer (ADR 0010).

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
| `table` | `<table>` |
| `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) | a label, its control and its error line in a `div` |
| `toggle-group` (`type="single"` or `"multiple"`), `toggle` | a row of buttons whose variant follows what is chosen |
| `item` (`asChild` for a row that is a link or a button) | a bordered `<li>` or a `<button>` row |
| `empty` | a "No … yet" line |
| `badge`, `tabs`, `alert-dialog`, `skeleton`, `separator`, `card`, `label` | their hand-rolled versions |

These components are also the web base layer a client app copies (`blocks/ui-*`, ADR 0424):
`node blocks/web-base.mjs` writes them from this folder, and `pnpm lint` fails when they differ.
A block needs a component that is not there yet: add it here (or take it from shadcn), name it in
`COMPONENTS` in `blocks/web-base.mjs`, run the generator, and add its preview
(`apps/screens/previews/ui-<name>.tsx`). Never write a component in `blocks/ui-*`, and never
hand-write in a screen an element one of these holds.

