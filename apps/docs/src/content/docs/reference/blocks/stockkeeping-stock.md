---
title: "stockkeeping-stock"
description: "Stock (stage 105 step 3): every part with how many each place holds and the total, a search, and one part opened beside the page to record its opening stock at a place or correct it."
editUrl: false
---

Stock (stage 105 step 3): every part with how many each place holds and the total, a search, and one part opened beside the page to record its opening stock at a place or correct it. The numbers are the host's (x.stockkeeping.stockList); an opening stock and a correction are the host's own operations (stock.opening, stock.adjust), which it gives only to whoever may change stock, so this shows its refusal and decides nothing.

<img class="cos-screen" src="/screens/stockkeeping-stock.png" alt="stockkeeping-stock, drawn with dummy data" width="960" height="605" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-stock` |
| Files | `stock.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-queue](/reference/blocks/ui-queue/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.stockList`](/packs/stockkeeping/tools/#stocklist)
- [`stock.opening`](/reference/operations/stock/#stockopening)
- [`stock.adjust`](/reference/operations/stock/#stockadjust)

Source: [packs/stockkeeping/blocks/stockkeeping-stock](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-stock).
