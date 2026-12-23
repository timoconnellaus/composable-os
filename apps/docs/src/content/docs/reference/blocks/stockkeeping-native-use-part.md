---
title: "stockkeeping-native-use-part"
description: "Using a part from the van, on the phone (the crew app's click-through, \"Use a part and take photos\"): the parts a place the person holds has, found by name, one pressed, how many set, and used."
editUrl: false
---

Using a part from the van, on the phone (the crew app's click-through, "Use a part and take photos"): the parts a place the person holds has, found by name, one pressed, how many set, and used. The host takes them off the place as the use is made (x.stockkeeping.useMine) and puts them back on Undo (putBackMine); each part used while the list is open keeps its Undo. The list stays open, so a second part is one more press (the owner's corrections of 18 December: add several without reopening; search where there is a list to pick from). What the part was used on is another pack's: the screen is told in words (`usedOn`), and tells what was used (`onUsed`) and put back (`onPutBack`) so that pack records it. Drawn inside the screen it is opened from: it has no screen of its own.

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-use-part.png" alt="stockkeeping-native-use-part, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-native-use-part` |
| Files | `use-part.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.myPlaces`](/packs/stockkeeping/tools/#myplaces)
- [`x.stockkeeping.myStockAt`](/packs/stockkeeping/tools/#mystockat)
- [`x.stockkeeping.useMine`](/packs/stockkeeping/tools/#usemine)
- [`x.stockkeeping.putBackMine`](/packs/stockkeeping/tools/#putbackmine)

Source: [packs/stockkeeping/blocks/stockkeeping-native-use-part](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-native-use-part).
