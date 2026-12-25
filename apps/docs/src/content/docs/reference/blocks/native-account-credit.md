---
title: "native-account-credit"
description: "Credit (stage 155), for the mobile app: what the signed-in customer has to spend with the business, what is kept for an order they haven't paid yet, what runs out next, and what went in and out, newest first, in plain words."
editUrl: false
---

Credit (stage 155), for the mobile app: what the signed-in customer has to spend with the business, what is kept for an order they haven't paid yet, what runs out next, and what went in and out, newest first, in plain words. A child they act for has their own (credit.mine: their own and their children's, never another member's). A gift card's code is added here, which is no purchase; spending credit is a checkout's, on the website (ADR 0714). Laid out as the payments list of .kim/mockups/gym/gym-credit/member.html (`?s=member`).

<img class="cos-screen cos-screen-native" src="/screens/native-account-credit.png" alt="native-account-credit, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account-credit` |
| Files | `credit.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`credit.mine`](/reference/operations/credit/#creditmine)
- [`giftCard.add`](/reference/operations/giftcard/#giftcardadd)

Source: [blocks/native-account-credit](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account-credit).
