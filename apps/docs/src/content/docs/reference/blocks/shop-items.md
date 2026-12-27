---
title: "shop-items"
description: "The shop page for a site (stage 84 step 1): the items on sale online as tiles, a picture, the name, the price and whether it has sold out, with a filter by category."
editUrl: false
---

The shop page for a site (stage 84 step 1): the items on sale online as tiles, a picture, the name, the price and whether it has sold out, with a filter by category. What is on sale, the prices and what a buyer is told of stock are the host's (`useItemsOnSale`); this lays them out. Each tile is a link to the item's page, so the page works rendered on the server, before any script runs, and search engines follow it.

<img class="cos-screen" src="/screens/shop-items.png" alt="shop-items, drawn with dummy data" width="900" height="467" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-items` |
| Files | `item-grid.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-card](/reference/blocks/ui-card/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.itemsOnSale`](/packs/shop/tools/#itemsonsale)

Source: [packs/shop/blocks/shop-items](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-items).
