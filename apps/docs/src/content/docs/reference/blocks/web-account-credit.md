---
title: "web-account-credit"
description: "Credit (stage 155), for the web: what the signed-in customer has to spend with the business, what is kept for an order they haven't paid yet, what runs out next, and what went in and out, newest first, in plain words."
editUrl: false
---

Credit (stage 155), for the web: what the signed-in customer has to spend with the business, what is kept for an order they haven't paid yet, what runs out next, and what went in and out, newest first, in plain words. A child they act for has their own (credit.mine: their own and their children's, never another member's). A gift card's code is added here. Shown in My account when the host lists the section (`me.portal`). Laid out as the payments list of .kim/mockups/gym/gym-credit/member.html (`?s=member`).

<img class="cos-screen" src="/screens/web-account-credit.png" alt="web-account-credit, drawn with dummy data" width="720" height="638" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-credit` |
| Files | `credit.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`credit.mine`](/reference/operations/credit/#creditmine)
- [`giftCard.add`](/reference/operations/giftcard/#giftcardadd)

Source: [blocks/web-account-credit](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-credit).
