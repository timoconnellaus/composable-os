---
title: "Stock: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `stock` | Stock | [stockkeeping-stock](/reference/blocks/stockkeeping-stock/) (`Stock`) | `stock`, 5 | [stockList](/packs/stockkeeping/tools/#stocklist), [askTransfer](/packs/stockkeeping/tools/#asktransfer) |   |
| `transfers` | Transfers | [stockkeeping-transfers](/reference/blocks/stockkeeping-transfers/) (`Transfers`) | `stock`, 20 | [transfers](/packs/stockkeeping/tools/#transfers), [sendTransfer](/packs/stockkeeping/tools/#sendtransfer) |   |
| `stocktakes` | Stocktakes | [stockkeeping-stocktakes](/reference/blocks/stockkeeping-stocktakes/) (`Stocktakes`) | `stock`, 30 | [stocktakes](/packs/stockkeeping/tools/#stocktakes), [startStocktake](/packs/stockkeeping/tools/#startstocktake) |   |

## Blocks

Each drawn with dummy data.

### stockkeeping-native-my-stock

Native. My stock, on the phone (stage 105 step 4): the stock places a person holds (their van), what each has in it, and counting it when a stocktake of it is open. [The block](/reference/blocks/stockkeeping-native-my-stock/).

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-my-stock.png" alt="stockkeeping-native-my-stock, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### stockkeeping-native-parts

Native. Counting a place on the phone (stage 105 step 4): the parts left to count and those counted, a part found by name, and the keypad that enters one part's count. [The block](/reference/blocks/stockkeeping-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-parts.png" alt="stockkeeping-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### stockkeeping-native-stocktakes

Native. Stocktakes on the phone (stage 105 step 4): the stocktakes not finished and those finished, a new one for a place, counting it part by part on a keypad, the differences, finishing and the finish's undo. [The block](/reference/blocks/stockkeeping-native-stocktakes/).

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-stocktakes.png" alt="stockkeeping-native-stocktakes, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### stockkeeping-native-use-part

Native. Using a part from the van, on the phone (the crew app's click-through, "Use a part and take photos"): the parts a place the person holds has, found by name, one pressed, how many set, and used. [The block](/reference/blocks/stockkeeping-native-use-part/).

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-use-part.png" alt="stockkeeping-native-use-part, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### stockkeeping-stock

Web. Stock (stage 105 step 3): every part with how many each place holds and the total, a search, and one part opened beside the page to record its opening stock at a place or correct it. [The block](/reference/blocks/stockkeeping-stock/).

<img class="cos-screen" src="/screens/stockkeeping-stock.png" alt="stockkeeping-stock, drawn with dummy data" width="960" height="671" loading="lazy" decoding="async" />

### stockkeeping-stocktakes

Web. Stocktakes (stage 105 step 3): the stocktakes not finished and those finished, "New stocktake" choosing the place, and one stocktake opened beside the page to count it, see its differences and finish it. [The block](/reference/blocks/stockkeeping-stocktakes/).

<img class="cos-screen" src="/screens/stockkeeping-stocktakes.png" alt="stockkeeping-stocktakes, drawn with dummy data" width="960" height="383" loading="lazy" decoding="async" />

### stockkeeping-transfers

Web. Transfers (stage 105, ADR 1890): the parts asked to go from one place to another. [The block](/reference/blocks/stockkeeping-transfers/).

<img class="cos-screen" src="/screens/stockkeeping-transfers.png" alt="stockkeeping-transfers, drawn with dummy data" width="960" height="386" loading="lazy" decoding="async" />
