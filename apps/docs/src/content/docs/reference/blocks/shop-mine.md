---
title: "shop-mine"
description: "Lockers and hire in My account on the website (stage 185): what somebody has, when it is due or next paid, and giving a locker up."
editUrl: false
---

Lockers and hire in My account on the website (stage 185): what somebody has, when it is due or next paid, and giving a locker up. It shows for whoever has something.

<img class="cos-screen" src="/screens/shop-mine.png" alt="shop-mine, drawn with dummy data" width="1024" height="199" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-mine` |
| Files | `my-hires.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.myHires`](/packs/shop/tools/#myhires)
- [`x.shop.giveUp`](/packs/shop/tools/#giveup)

Source: [packs/shop/blocks/shop-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-mine).
