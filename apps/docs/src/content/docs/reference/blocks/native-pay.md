---
title: "native-pay"
description: "Paying by card in the mobile app for something used in person (stage 171, ADRs 2310 to 2312; agreed mock-ups: .kim/mockups/gym/plans/member.html \"room\", .kim/mockups/gym/coaching/ \"book-a-coach\"): what it is, until when it is held, what pays, and one button that says the amount."
editUrl: false
---

Paying by card in the mobile app for something used in person (stage 171, ADRs 2310 to 2312; agreed mock-ups: .kim/mockups/gym/plans/member.html "room", .kim/mockups/gym/coaching/ "book-a-coach"): what it is, until when it is held, what pays, and one button that says the amount. The app opens the payment provider's own page in a browser sheet, or charges the card the person has with the business already. There is no card field here, and nothing is worked out here: the amount, the split with credit and how it went are the host's answers, asked again each time the person comes back.

<img class="cos-screen cos-screen-native" src="/screens/native-pay.png" alt="native-pay, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-pay` |
| Files | `pay-step.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)

Source: [blocks/native-pay](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-pay).
