---
title: "stockkeeping-native-my-stock"
description: "My stock, on the phone (stage 105 step 4): the stock places a person holds (their van), what each has in it, and counting it when a stocktake of it is open."
editUrl: false
---

My stock, on the phone (stage 105 step 4): the stock places a person holds (their van), what each has in it, and counting it when a stocktake of it is open. A holder neither starts nor finishes a stocktake: those are the storeperson's. Which places are theirs, what they may read and every refusal are the pack's tools' (x.stockkeeping.myPlaces, myStockAt, myStocktake, countMine). Given the transfer hooks too, the place's screen carries its moving stock: the load list, what it is asked to send and what it has sent (moving.tsx).

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-my-stock.png" alt="stockkeeping-native-my-stock, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-native-my-stock` |
| Files | `my-stock-screen.tsx`, `moving.tsx`, `LICENSE` |
| Depends on | [stockkeeping-native-parts](/reference/blocks/stockkeeping-native-parts/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.myPlaces`](/packs/stockkeeping/tools/#myplaces)
- [`x.stockkeeping.myStockAt`](/packs/stockkeeping/tools/#mystockat)
- [`x.stockkeeping.myStocktake`](/packs/stockkeeping/tools/#mystocktake)
- [`x.stockkeeping.countMine`](/packs/stockkeeping/tools/#countmine)
- [`x.stockkeeping.myTransfers`](/packs/stockkeeping/tools/#mytransfers)
- [`x.stockkeeping.sendMine`](/packs/stockkeeping/tools/#sendmine)
- [`x.stockkeeping.undoSendMine`](/packs/stockkeeping/tools/#undosendmine)
- [`x.stockkeeping.receiveMine`](/packs/stockkeeping/tools/#receivemine)
- [`x.stockkeeping.undoReceiveMine`](/packs/stockkeeping/tools/#undoreceivemine)
- [`x.stockkeeping.cancelMine`](/packs/stockkeeping/tools/#cancelmine)
- [`x.stockkeeping.partsToAsk`](/packs/stockkeeping/tools/#partstoask)
- [`x.stockkeeping.askMine`](/packs/stockkeeping/tools/#askmine)
- [`x.stockkeeping.cancelAskMine`](/packs/stockkeeping/tools/#cancelaskmine)

Source: [packs/stockkeeping/blocks/stockkeeping-native-my-stock](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-native-my-stock).
