# Tokens for the code

**These files are the source now (ADR 1830).** They were first exported from the FigCraft library;
edit `tokens.css` by hand, then run `node design/tools/native-brands.mjs`, which writes the phone's
brands from it. The rest of this page records the export.

The library's variables, exported from `design/library.figcraft` for the code to read. The staff app
(`apps/app/src/styles.css`) and the frames check's page (`apps/screens/frames/frames.css`) load
`tokens.css` over packages/ui's own theme, and wear a product's theme by `data-brand` on `<html>`
(ADR 1041 as amended 2026-12-11); dark is `data-theme="Dark"`. This is also the map of what matches
and what does not. Compared with
`packages/ui/src/styles/globals.css` and `blocks/native-base/theme.ts` on `origin/main`, 2026-12-09.

| File | What it is |
| --- | --- |
| `tokens.dtcg.json` | Base, Brand, Theme and Radius as design tokens (DTCG 2025.10), every mode's value under `$extensions` |
| `tokens.css` | The same as CSS custom properties: the default on `:root`, each other mode on `[data-brand="…"]` and `[data-theme="Dark"]` |
| `tokens.tailwind.css` | The same as a Tailwind v4 stylesheet (`@theme`) |
| `type.json` | The 17 text styles, each naming its Base family, weight, size and line height |
| `modes.md` | Proof that each of the eight modes Theme had before resolves to the same values now |

Made with `variable.export {collections: ["Base","Brand","Theme","Radius"], format: "dtcg" | "css" | "tailwind", path}`
and `style.list {type: "text"}`, then `biome check --write design/tokens`. Space is in Base
(`space/…`), not a collection of its own.

## The web: `globals.css`

**Names that match: all 32.** Every custom property in `:root` and `.dark` has a Theme role of
the same name. In the Composable OS brand 30 of 32 resolve to the same colour in light and all 32
in dark (the code's oklch values converted to sRGB). The two that differ in light, since 2026-12-09:
`muted-foreground` is #686868 (the code: #737373) and `destructive` is #c9000a (the code: #e7000b),
so that text in them reaches 4.5 to 1 on every ground (design/README.md, Variables). The code has
not followed yet.

`background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `accent`, `accent-foreground`, `destructive`, `border`, `input`, `ring`, `success`, `chart-1`, `chart-2`, `chart-3`, `chart-4`, `chart-5`, `sidebar`, `sidebar-foreground`, `sidebar-primary`, `sidebar-primary-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, `sidebar-ring`.

Radius matches too: `--radius` is 0.625rem, so `radius-sm`, `-md`, `-lg`, `-xl` are 6, 8, 10 and 14
in both.

**What the code has that the library lacks: nothing.**

**What the library has that the code lacks: 72 Theme roles.**

- Warning box (3): `warning-border`, `warning-bg`, `warning-foreground`.
- Fixed colours (3): `white`, `overlay`, `transparent`.
- A role at an opacity (the code writes `bg-primary/90`) (25): `ring-50`, `destructive-10`, `destructive-20`, `destructive-40`, `destructive-60`, `destructive-90`, `primary-90`, `secondary-80`, `secondary-90`, `accent-50`, `input-30`, `input-50`, `input-80`, `foreground-60`, `muted-50`, `border-50`, `background-10`, `background-20`, `sidebar-foreground-70`, `destructive-5`, `destructive-30`, `muted-60`, `muted-40`, `muted-30`, `primary-foreground-20`.
- Component colours (17): `ring-destructive`, `button-destructive-bg`, `button-outline-bg`, `button-outline-border`, `button-outline-hover-bg`, `ghost-hover-bg`, `field-bg`, `field-hover-bg`, `switch-track-off`, `switch-thumb-on`, `switch-thumb-off`, `tabs-trigger-fg`, `tabs-trigger-active-bg`, `tabs-trigger-active-border`, `kbd-tooltip-bg`, `destructive-focus-bg`, `button-radius`.
- Brand roles (6): `primary-ink`, `attention`, `heading-family`, `heading-weight`, `heading-case`, `button-radius`.
- The frame of the app (11): `topbar`, `topbar-foreground`, `topbar-muted-foreground`, `topbar-border`, `topbar-muted`, `topbar-primary`, `topbar-primary-foreground`, `topbar-field`, `topbar-field-border`, `slice-current`, `sidebar-current`.
- Kinds (8): `kind-sky`, `kind-emerald`, `kind-amber`, `kind-violet`, `kind-rose`, `kind-teal`, `kind-orange`, `kind-indigo`.

The code also lacks:

- **Brand.** `globals.css` holds one look. The library's Brand has four modes (Composable OS,
  Tradies, Gym, Ghetto Movement), 80 values each, light and dark.
- **Base.** The code uses Tailwind's own scales. The library's spacing is Tailwind's (`space/4` is
  16 px). Steps Tailwind's default classes do not name: `space/0-75` (3 px, the code's `p-[3px]`),
  `space/8-5` (34), `space/13` (52), `space/15` (60), `space/40` (160), `space/50` (200).
- **Text sizes outside Tailwind's:** 8.5, 9, 10, 10.5, 11, 13, 15, 17, 22 and 28 px (Tailwind has 12, 14,
  16, 18, 20, 24, 30, 36, 48).
- **Faces:** `font/sans` Inter, `font/display` Impact, `font/mono` Menlo. `globals.css` sets no face.

## The phone: `blocks/native-base/theme.ts`

The code's names are the library's `native/<name>` roles. Values are the Composable OS brand's,
light then dark. "brand" is a value the app's `brand.ts` supplies.

| `theme.color` | Code, light | Library, light | Code, dark | Library, dark | The library role points at |
| --- | --- | --- | --- | --- | --- |
| `background` | brand | #ffffff | brand | #0a0a0a | `background` |
| `surface` | #f4f4f5 | #f4f4f5 | #18181b | #18181b | `light/native/surface` |
| `text` | brand | #0a0a0a | brand | #fafafa | `foreground` |
| `muted` | #686868 | #686868 | #a1a1a1 | #a1a1a1 | `muted-foreground` |
| `primary` | brand | #171717 | brand | #e5e5e5 | `primary` |
| `onPrimary` | brand | #fafafa | brand | #171717 | `primary-foreground` |
| `border` | #e5e5e5 | #e5e5e5 | rgba(255,255,255,0.1) | #ffffff@10 | `border` |
| `danger` | #c9000a | #c9000a | #ff6467 | #ff6467 | `destructive` |
| `dangerText` | #b91c1c | #b91c1c | #fca5a5 | #fca5a5 | `red/600` |
| `success` | #16a34a | #16a34a | #26c55f | #26c55f | `success` |
| `successSurface` | #dcfce7 | #dcfce7 | #052e16 | #052e16 | `green/200` |
| `dangerSurface` | #fee2e2 | #fee2e2 | #450a0a | #450a0a | `red/100` |
| `info` | #0ea5e9 | #0ea5e9 | #0ea5e9 | #0ea5e9 | `sky/500` |
| `warning` | #f59e0b | #f59e0b | #f59e0b | #f59e0b | `amber/520` |
| `scrim` | rgba(0,0,0,0.3) | #000000@30 | rgba(0,0,0,0.6) | #000000@60 | `black-a30-2` |
| `codeBackground` | brand | #ffffff | brand | #ffffff | `white` |
| `onImage` | #ffffff | #ffffff | #ffffff | #ffffff | `white` |

- **Names that match:** all 17 colours.
- **Values that differ:** none since stage 95 step 7: `muted`, `border`, `danger` and `success` take
  the library's values, and `brand.ts`'s default `text` and `primary` are the library's (#0a0a0a
  and #171717).
- **What the code has besides (stage 95):** `popover`, `primaryText`, `black`, `white` and the
  chrome roles in `theme.color`; the `map/*` roles as `theme.map`; the parts' four shadows as
  `theme.shadow`.
- **What the code lacks:** `native/transparent`, `native/buttonBorder`; a brand's
  dark set (`brand.ts` holds four colours, with no dark values and no title face or button corner).
- **What the library lacks:** nothing among the colours. `theme.space` (xs 4, sm 8, md 16, lg 24) is
  `space/1`, `2`, `4` and `6`; `theme.radius` 8 is `corner/8`; `theme.font` (body 16, small 13,
  title 24) is `text/16`, `text/13` and `text/24`; `theme.target` 48 is `space/12`. The library has
  the values and no roles named `xs`, `sm`, `md`, `lg`, `body`, `small`, `title` or `target`.
