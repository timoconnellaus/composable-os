# The theme's tokens

`tokens.css` holds every colour, size and face the products' themes use, as CSS custom properties.
It is written by hand. After a change, run `node design/tools/native-brands.mjs`: it writes the
phone's copy, `blocks/native-base/brands.ts`, and the themes a product may name,
`packages/product/src/themes.ts` (each brand whose `--brand-of` is `"product"`). `pnpm lint` fails
while either differs.

The staff app (`apps/app/src/styles.css`) and the mock-ups' page (`apps/screens/frames/frames.css`)
load it over `packages/ui`'s own theme (`packages/ui/src/styles/globals.css`). A page wears a
product's theme by `data-brand` on `<html>` (ADR 1041 as amended 2026-12-11), and dark by
`data-theme="Dark"`.

| Part of `tokens.css` | What it holds |
| --- | --- |
| The first `:root` | The raw values: palette, spacing, corners, faces, weights, text sizes, line heights |
| The second `:root`, then each `[data-brand="…"]` | What a brand chooses: the default (Composable OS), then Tradies, Gym and Ghetto Movement, each naming raw values. `light-*` and `dark-*` are its colours in each theme |
| `:root`, then `[data-theme="Dark"]` | The roles a part reads (`primary`, `border`, `topbar`), light then dark, each pointing at the brand |
| The last `:root` | The corner sizes (`radius-sm` to `radius-xl`) |

A part reads a role, never a raw value. What a role is for, and what a brand can change, is in
[`design/README.md`](../README.md), Themes. A colour in the default theme is in two places,
`globals.css` and here: change both.

The phone's roles are the `native-*` ones, under the names `blocks/native-base/theme.ts` uses. The
sizes there (`theme.space`, `theme.radius`, `theme.font`, `theme.target`) are the phone's own.
