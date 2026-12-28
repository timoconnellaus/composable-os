---
title: "shop-native-shop"
description: "The shop in the app (stage 185): what is on sale, the basket, paying by card and collecting at the desk, how each order stands (\"Ready to collect\"), and the way in to lockers and hire."
editUrl: false
---

The shop in the app (stage 185): what is on sale, the basket, paying by card and collecting at the desk, how each order stands ("Ready to collect"), and the way in to lockers and hire. What can be bought here, prices and stock are the host's. `useShopRow` is what an app puts under Account: no row for a business with nothing to buy or hire.

<img class="cos-screen cos-screen-native" src="/screens/shop-native-shop.png" alt="shop-native-shop, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-native-shop` |
| Files | `shop-screen.tsx`, `item-page.tsx`, `basket-page.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-pay](/reference/blocks/native-pay/), [shop-native-mine](/reference/blocks/shop-native-mine/), [shop-native-parts](/reference/blocks/shop-native-parts/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.itemsOnSale`](/packs/shop/tools/#itemsonsale)
- [`x.shop.deliveryOptions`](/packs/shop/tools/#deliveryoptions)
- [`x.shop.wantedMine`](/packs/shop/tools/#wantedmine)
- [`x.shop.tellMe`](/packs/shop/tools/#tellme)
- [`order.prices`](/reference/operations/order/#orderprices)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`order.startInApp`](/reference/operations/order/#orderstartinapp)
- [`my.list`](/reference/operations/my/#mylist)

Source: [packs/shop/blocks/shop-native-shop](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-native-shop).
