---
title: "shop-checkout"
description: "Checkout for a site (stage 84 step 1): how the basket gets to the buyer (posted or collected), the address for post, their email when they are not signed in, what must be agreed to first, then the payment provider's page and back."
editUrl: false
---

Checkout for a site (stage 84 step 1): how the basket gets to the buyer (posted or collected), the address for post, their email when they are not signed in, what must be agreed to first, then the payment provider's page and back. The host prices it all (`order.quote` as the buyer chooses, `order.start` when they pay), holds the stock while they pay, refuses what cannot be sent where they asked, and decides what must be agreed to: this asks and shows the answer. A promo code is typed beside the total, which is priced again with it (stage 170). What must be agreed to first (stage 44: an agreement attached to "Buying from the shop") is the host's refusal of "Pay": the documents are shown inline (the web-agree block's step) and "Pay" is tried again. A visitor's agreements and address travel in the buying call, held in memory until then. `OrderPlaced` is the page the provider sends the buyer back to: the order's real state from the host, asked again while the provider's word has not arrived, and the basket emptied once paid.

<img class="cos-screen" src="/screens/shop-checkout.png" alt="shop-checkout, drawn with dummy data" width="640" height="948" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-checkout` |
| Files | `checkout.tsx`, `LICENSE` |
| Depends on | [ui-address-field](/reference/blocks/ui-address-field/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/), [web-agree](/reference/blocks/web-agree/), [web-pay](/reference/blocks/web-pay/), [web-who-can](/reference/blocks/web-who-can/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.deliveryOptions`](/packs/shop/tools/#deliveryoptions)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`order.start`](/reference/operations/order/#orderstart)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`order.get`](/reference/operations/order/#orderget)
- [`order.view`](/reference/operations/order/#orderview)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`agreement.guestVersions`](/reference/operations/agreement/#agreementguestversions)
- [`address.suggest`](/reference/operations/address/#addresssuggest)
- [`address.pick`](/reference/operations/address/#addresspick)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)

Source: [packs/shop/blocks/shop-checkout](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-checkout).
