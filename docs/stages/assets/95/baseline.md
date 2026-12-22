# Stage 95 baseline: the three parts checks on 2026-12-09

The library at `design/figcraft` `ac292e648` against the code at stage 95 step 1. Every line below
is in `design/parts-known.json`; steps 3 to 8 remove their own. Run on an M-series Mac, Node 24.

| Check | Command | Time | Result |
| --- | --- | --- | --- |
| Links | `node design/tools/parts-links.mjs` | 8 to 12 s | 366 parts, 214 problems |
| Styles | `node design/tools/parts-styles.mjs` | 44 s | 379 variants drawn, 181 not drawn, 707 differences |
| Pictures | `node design/tools/parts-pictures.mjs` | 230 s | 17 variants match, 543 fail |

## Links: 214

| Problem | Count | Fixed by |
| --- | --- | --- |
| Links to nothing: the part is not built yet | 118 | steps 3 to 7 |
| A variant value no prop value matches | 46 | step 8, or the generator |
| Its code is in `apps/` | 25 | step 8 (the moves) |
| A prop value no variant draws | 25 | step 8, or the design |

## Styles: 707

| What | Lines |
| --- | --- |
| Not drawn alone (needs a preview, or the part's move out of `apps/app`) | 181 |
| Font (family, size, weight, line height) | 126 |
| Fill | 115 |
| Padding | 80 |
| Width or height | 49 |
| Theme variables (`packages/ui`'s CSS against the library's) | 38 |
| Stroke | 29 |
| Gap | 14 |
| Corners | 10 |
| Other (text colour and the rest) | 65 |

## Pictures: 543

| What | Variants |
| --- | --- |
| Not drawn (the same causes as styles, and 32 that would not photograph in 5 s) | 213 |
| Over 1% of the picture differs | 169 |
| The sizes differ | 161 |

Most of the "differs" lines on parts that otherwise match (buttons, fields, badges at 1 to 6%) are
the font: FigCraft draws Inter 4.001's static files, the page `@fontsource-variable/inter`, and
`inspect.compare` names the label as the layer that differs. That is the one result that is not
deterministic from run to run (anti-aliasing; a percentage moves by a few tenths), which is why the
known list holds a variant's failure without its numbers. Check 1 and check 2 give the same lines
every run.

The most common reasons a part is not drawn: a compound part's piece outside its parent (40, React
"element type is invalid", and 10 Radix items outside their group), the app's parts that need the
app (`data-table.tsx`, `tasks.tsx`: until step 8 moves them), and parts that need data the
variant does not give (21).
