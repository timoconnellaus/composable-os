---
title: "shop-native-mine"
description: "Lockers and hire in the app (stage 185): what somebody has now with when it is due or next paid, giving a locker up, and taking a free one."
editUrl: false
---

Lockers and hire in the app (stage 185): what somebody has now with when it is due or next paid, giving a locker up, and taking a free one. Nothing is paid here: it goes on their next payment, and the host refuses one that needs a payment they don't have. Two ways in: `MyHiresScreen` is a section of My account for whoever has one, and the shop opens `MyHiresPage` for whoever may take one.

<img class="cos-screen cos-screen-native" src="/screens/shop-native-mine.png" alt="shop-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-native-mine` |
| Files | `my-hires.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [shop-native-parts](/reference/blocks/shop-native-parts/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.myHires`](/packs/shop/tools/#myhires)
- [`x.shop.takeOne`](/packs/shop/tools/#takeone)
- [`x.shop.giveUp`](/packs/shop/tools/#giveup)

Source: [packs/shop/blocks/shop-native-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-native-mine).
