---
title: "web-gift-card"
description: "Buying a gift card (stage 155), for the web: an amount, who it is for and their email, a message, and the day it is sent."
editUrl: false
---

Buying a gift card (stage 155), for the web: an amount, who it is for and their email, a message, and the day it is sent. The amounts are the business's (giftCard.forSale); the host starts the order (giftCard.buy), the payment provider takes the money, and the host emails the card to them on its day, with a code to spend or add to their credit. Nothing here ever shows the code. The two names are what the card says ("Mum and Dad"), so each is one box.

<img class="cos-screen" src="/screens/web-gift-card.png" alt="web-gift-card, drawn with dummy data" width="640" height="514" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-gift-card` |
| Files | `gift-card.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-textarea](/reference/blocks/ui-textarea/), [web-pay](/reference/blocks/web-pay/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`giftCard.forSale`](/reference/operations/giftcard/#giftcardforsale)
- [`giftCard.buy`](/reference/operations/giftcard/#giftcardbuy)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`order.checkout`](/reference/operations/order/#ordercheckout)

Source: [blocks/web-gift-card](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-gift-card).
