---
title: "stockkeeping-stock"
description: "Stock (stage 105 step 3): every part with how many each place holds and the total, a search, and one part opened beside the page to record its opening stock at a place or correct it."
editUrl: false
---

Stock (stage 105 step 3): every part with how many each place holds and the total, a search, and one part opened beside the page to record its opening stock at a place or correct it. The numbers are the host's (x.stockkeeping.stockList); an opening stock and a correction are the host's own operations (stock.opening, stock.adjust), which it gives only to whoever may change stock, so this shows its refusal and decides nothing. Below minimum (ADR 1890): the parts a place holds fewer of than its minimum, each with "Move stock in" (move-in.tsx), which asks for a transfer from another place. What was just asked for is said at the top with Undo, which cancels the transfer while it has not been sent.

<img class="cos-screen" src="/screens/stockkeeping-stock.png" alt="stockkeeping-stock, drawn with dummy data" width="960" height="671" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-stock` |
| Files | `stock.tsx`, `move-in.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-option-card](/reference/blocks/ui-option-card/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.stockList`](/packs/stockkeeping/tools/#stocklist)
- [`stock.opening`](/reference/operations/stock/#stockopening)
- [`stock.adjust`](/reference/operations/stock/#stockadjust)
- [`x.stockkeeping.setMinimum`](/packs/stockkeeping/tools/#setminimum)
- [`x.stockkeeping.askTransfer`](/packs/stockkeeping/tools/#asktransfer)
- [`x.stockkeeping.cancelTransfer`](/packs/stockkeeping/tools/#canceltransfer)
- [`user.list`](/reference/operations/user/#userlist)

Source: [packs/stockkeeping/blocks/stockkeeping-stock](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-stock).
