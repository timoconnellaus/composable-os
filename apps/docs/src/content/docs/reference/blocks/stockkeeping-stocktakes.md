---
title: "stockkeeping-stocktakes"
description: "Stocktakes (stage 105 step 3): the stocktakes not finished and those finished, \"New stocktake\" choosing the place, and one stocktake opened beside the page to count it, see its differences and finish it."
editUrl: false
---

Stocktakes (stage 105 step 3): the stocktakes not finished and those finished, "New stocktake" choosing the place, and one stocktake opened beside the page to count it, see its differences and finish it. The list, who may start one and the refusal of a second for a place are the pack's tools' answers (x.stockkeeping.stocktakes, places, startStocktake).

<img class="cos-screen" src="/screens/stockkeeping-stocktakes.png" alt="stockkeeping-stocktakes, drawn with dummy data" width="960" height="383" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-stocktakes` |
| Files | `stocktakes.tsx`, `stocktake.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-option-card](/reference/blocks/ui-option-card/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-radio-group](/reference/blocks/ui-radio-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.places`](/packs/stockkeeping/tools/#places)
- [`x.stockkeeping.stockAt`](/packs/stockkeeping/tools/#stockat)
- [`x.stockkeeping.stocktakes`](/packs/stockkeeping/tools/#stocktakes)
- [`x.stockkeeping.stocktake`](/packs/stockkeeping/tools/#stocktake)
- [`x.stockkeeping.startStocktake`](/packs/stockkeeping/tools/#startstocktake)
- [`x.stockkeeping.count`](/packs/stockkeeping/tools/#count)
- [`x.stockkeeping.finishStocktake`](/packs/stockkeeping/tools/#finishstocktake)
- [`x.stockkeeping.undoFinish`](/packs/stockkeeping/tools/#undofinish)

Source: [packs/stockkeeping/blocks/stockkeeping-stocktakes](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-stocktakes).
