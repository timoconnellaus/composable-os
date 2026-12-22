---
title: "stockkeeping-native-parts"
description: "Counting a place on the phone (stage 105 step 4): the parts left to count and those counted, a part found by name, and the keypad that enters one part's count."
editUrl: false
---

Counting a place on the phone (stage 105 step 4): the parts left to count and those counted, a part found by name, and the keypad that enters one part's count. Shared by the storeperson's stocktakes and a holder's own van; which tool reads and which enters is the screen's (count or countMine, stockAt or myStockAt), and every refusal shown is the tool's. While a place is counted the list shows no recorded number: a count is what was found, not what was expected.

<img class="cos-screen cos-screen-native" src="/screens/stockkeeping-native-parts.png" alt="stockkeeping-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-native-parts` |
| Files | `counting.tsx`, `kept.ts`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/stockkeeping/blocks/stockkeeping-native-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-native-parts).
