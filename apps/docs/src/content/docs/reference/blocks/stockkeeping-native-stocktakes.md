---
title: "stockkeeping-native-stocktakes"
description: "Stocktakes on the phone (stage 105 step 4): the stocktakes not finished and those finished, a new one for a place, counting it part by part on a keypad, the differences, finishing and the finish's undo."
editUrl: false
---

Stocktakes on the phone (stage 105 step 4): the stocktakes not finished and those finished, a new one for a place, counting it part by part on a keypad, the differences, finishing and the finish's undo. Every number and every rule is the host's and the pack's tools' (x.stockkeeping.stocktakes, places, startStocktake, stocktake, count, finishStocktake, undoFinish); this draws their answers and their refusals. While a place is counted the list shows no recorded number: a count is what was found, not what was expected.

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-stocktakes.png" alt="stockkeeping-native-stocktakes, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-native-stocktakes` |
| Files | `stocktakes-screen.tsx`, `LICENSE` |
| Depends on | [stockkeeping-native-parts](/reference/blocks/stockkeeping-native-parts/), [native-base](/reference/blocks/native-base/) |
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

Source: [packs/stockkeeping/blocks/stockkeeping-native-stocktakes](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-native-stocktakes).
