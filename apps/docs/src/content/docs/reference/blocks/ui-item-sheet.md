---
title: "ui-item-sheet"
description: "The sheet an item opens in: from the right on a desktop, from the bottom on a phone."
editUrl: false
---

The sheet an item opens in: from the right on a desktop, from the bottom on a phone. Inside a SideDock with room for both, it opens beside the page instead, which narrows. Written by hand from the generator's draft (design/library.figcraft#ItemSheet). Its two widths differ by the side the sheet comes from, which is a prop of the sheet and not a class, so the generator refuses the set (variant-mismatch); and a sheet is opened and closed, which a drawing does not say.

<img class="cos-screen" src="/screens/ui-item-sheet.png" alt="ui-item-sheet, drawn with dummy data" width="640" height="528" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-item-sheet` |
| Files | `item-sheet.tsx`, `LICENSE` |
| Depends on | [ui-hooks](/reference/blocks/ui-hooks/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-item-sheet](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-item-sheet).
