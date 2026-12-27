---
title: "shop-basket"
description: "The basket for a site (stage 84 step 1): what the buyer has put in it, kept on their device, each line priced by the host (`order.quote`), with how many and a way to take it out, the goods' total and the way on to checkout."
editUrl: false
---

The basket for a site (stage 84 step 1): what the buyer has put in it, kept on their device, each line priced by the host (`order.quote`), with how many and a way to take it out, the goods' total and the way on to checkout. Nothing here prices anything: the lines, their totals and what has sold out are the host's answer for the basket as it is now.

<img class="cos-screen" src="/screens/shop-basket.png" alt="shop-basket, drawn with dummy data" width="640" height="409" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-basket` |
| Files | `basket.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`order.quote`](/reference/operations/order/#orderquote)

Source: [packs/shop/blocks/shop-basket](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-basket).
