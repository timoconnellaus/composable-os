---
title: "stockkeeping-transfers"
description: "Transfers (stage 105, ADR 1890): the parts asked to go from one place to another."
editUrl: false
---

Transfers (stage 105, ADR 1890): the parts asked to go from one place to another. Those not received yet, newest first, and the last that ended. One opens beside the page with its parts and what both places hold: mark it sent, mark it received, or cancel it. The stock moves in the host as a transfer is sent and received (x.stockkeeping.sendTransfer, receiveTransfer), never here; cancelling one already sent puts its parts back where they came from, so it asks first.

<img class="cos-screen" src="/screens/stockkeeping-transfers.png" alt="stockkeeping-transfers, drawn with dummy data" width="960" height="386" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [stockkeeping](/packs/stockkeeping/screens/) |
| Add it | `cos add stockkeeping-transfers` |
| Files | `transfers.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-queue](/reference/blocks/ui-queue/) |
| Packages | `@composable-os/client`, `@composable-os/pack-stockkeeping` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.stockkeeping.transfers`](/packs/stockkeeping/tools/#transfers)
- [`x.stockkeeping.sendTransfer`](/packs/stockkeeping/tools/#sendtransfer)
- [`x.stockkeeping.receiveTransfer`](/packs/stockkeeping/tools/#receivetransfer)
- [`x.stockkeeping.cancelTransfer`](/packs/stockkeeping/tools/#canceltransfer)
- [`user.list`](/reference/operations/user/#userlist)

Source: [packs/stockkeeping/blocks/stockkeeping-transfers](https://github.com/timoconnellaus/composable-os/tree/main/packs/stockkeeping/blocks/stockkeeping-transfers).
