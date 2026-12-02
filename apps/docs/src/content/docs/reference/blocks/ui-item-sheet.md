---
title: "ui-item-sheet"
description: "An item's sheet (stage 86 Part F, U30): what one action needs and its button, nothing more."
editUrl: false
---

An item's sheet (stage 86 Part F, U30): what one action needs and its button, nothing more. A side sheet 420px wide on a laptop, the list still in sight beside it; a bottom sheet on a phone. Expanded (⤢), the same sheet takes two thirds of the screen (all of it on a phone) and shows the item's sections as tabs, the action at the foot and "Open &lt;object&gt; page" at the top. Every word comes in from the caller's message file (U32).

<img class="cos-screen" src="/screens/ui-item-sheet.png" alt="ui-item-sheet, drawn with dummy data" width="1024" height="768" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-item-sheet` |
| Files | `item-sheet.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-tabs](/reference/blocks/ui-tabs/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-item-sheet](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-item-sheet).
