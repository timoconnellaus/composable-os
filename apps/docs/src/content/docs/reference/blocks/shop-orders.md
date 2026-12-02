---
title: "shop-orders"
description: "Orders to send, for staff (stage 86 step 2; the queue pattern, U35): the paid orders left to pack, post or hand over, oldest first."
editUrl: false
---

Orders to send, for staff (stage 86 step 2; the queue pattern, U35): the paid orders left to pack, post or hand over, oldest first. Over them, how many wait and how long the oldest has. Each order is one row: its goods' picture, the buyer, what to pack, how it gets there and how long it has waited, with the next thing to do as a button on the row (U30): "Mark packed" (taken back by Undo), then "Mark sent" or "Ready to collect", then "Collected", each of those held five seconds with Undo because nothing leads back from it (U20). "Mark sent" also opens a sheet for the courier and tracking number; pressing a row opens the same sheet on the whole order. A day's-work screen (docs/screen-standards.md, D1 to D5). It holds no rule. Which orders wait, what is in them, which moves a shipment may make and who made one first when two people press at once are the host's: a move it did not make is said on the row, in the pack's words. Every word is the pack's message file's (U32).

<img class="cos-screen" src="/screens/shop-orders.png" alt="shop-orders, drawn with dummy data" width="760" height="550" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-orders` |
| Files | `orders.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-row-action](/reference/blocks/ui-row-action/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-thumbs](/reference/blocks/ui-thumbs/), [ui-work-row](/reference/blocks/ui-work-row/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.shipmentsToSend`](/packs/shop/tools/#shipmentstosend)
- [`x.shop.markPacked`](/packs/shop/tools/#markpacked)
- [`x.shop.undoPacked`](/packs/shop/tools/#undopacked)
- [`x.shop.markSent`](/packs/shop/tools/#marksent)
- [`x.shop.markReady`](/packs/shop/tools/#markready)
- [`x.shop.markCollected`](/packs/shop/tools/#markcollected)

Source: [packs/shop/blocks/shop-orders](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-orders).
