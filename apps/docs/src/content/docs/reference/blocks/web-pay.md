---
title: "web-pay"
description: "The step before the payment page (stage 155), for the web: what is due, what a gift card and the customer's own credit pay of it, and what is left for the card."
editUrl: false
---

The step before the payment page (stage 155), for the web: what is due, what a gift card and the customer's own credit pay of it, and what is left for the card. Credit is used first unless they say not to; a gift card's code is typed here, by a guest too, and the total drops before anything is paid. Every checkout block shows this once its order has started, so it is one screen. Every amount is the host's (order.toPay, and order.checkout charges the same): nothing here adds or takes away. With no credit and no gift card to use there is nothing to choose, and the provider's page opens at once, as it did before. When credit covers everything the host marks the order paid and the customer goes straight to `returnUrl`.

<img class="cos-screen" src="/screens/web-pay.png" alt="web-pay, drawn with dummy data" width="560" height="349" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-pay` |
| Files | `pay.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`order.checkout`](/reference/operations/order/#ordercheckout)

Source: [blocks/web-pay](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-pay).
