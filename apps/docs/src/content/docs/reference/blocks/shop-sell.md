---
title: "shop-sell"
description: "A sale at the desk (stage 185): press what they are buying, choose who, take the payment."
editUrl: false
---

A sale at the desk (stage 185): press what they are buying, choose who, take the payment. The host prices it, with their plan's price, and takes it off this location's shelf. A day's-work screen.

<img class="cos-screen" src="/screens/shop-sell.png" alt="shop-sell, drawn with dummy data" width="1280" height="385" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-sell` |
| Files | `sell.tsx`, `sale.tsx`, `LICENSE` |
| Depends on | [shop-parts](/reference/blocks/shop-parts/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.shelf`](/packs/shop/tools/#shelf)
- [`x.shop.findPeople`](/packs/shop/tools/#findpeople)
- [`location.list`](/reference/operations/location/#locationlist)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`order.start`](/reference/operations/order/#orderstart)
- [`order.cancel`](/reference/operations/order/#ordercancel)
- [`order.useCredit`](/reference/operations/order/#orderusecredit)
- [`order.recordPayment`](/reference/operations/order/#orderrecordpayment)
- [`credit.get`](/reference/operations/credit/#creditget)
- [`user.me`](/reference/operations/user/#userme)

Source: [packs/shop/blocks/shop-sell](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-sell).
