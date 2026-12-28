---
title: "shop-item"
description: "An item's page for a site (stage 84 step 1): its pictures, name, price and description, a choice for each of its options (Size, Colour), how many, whether the version chosen is low or sold out, and \"Add to basket\"."
editUrl: false
---

An item's page for a site (stage 84 step 1): its pictures, name, price and description, a choice for each of its options (Size, Colour), how many, whether the version chosen is low or sold out, and "Add to basket". What is on sale, the price and what a buyer is told of stock are the host's (`useItem`); the basket is the buyer's, on their device (`useBasket`), and the host prices it again in the basket and refuses what has gone.

<img class="cos-screen" src="/screens/shop-item.png" alt="shop-item, drawn with dummy data" width="900" height="567" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-item` |
| Files | `item-page.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.itemsOnSale`](/packs/shop/tools/#itemsonsale)
- [`x.shop.wantedMine`](/packs/shop/tools/#wantedmine)
- [`x.shop.tellMe`](/packs/shop/tools/#tellme)
- [`order.prices`](/reference/operations/order/#orderprices)

Source: [packs/shop/blocks/shop-item](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-item).
