---
title: "native-who-can"
description: "What opens a price that is not for everyone, for the mobile app (stage 170, ADRs 2300 and 2301; agreed mock-up: .kim/mockups/gym/offers/member.html): the whole phone, asking which card they have, which staff then check, or their postcode."
editUrl: false
---

What opens a price that is not for everyone, for the mobile app (stage 170, ADRs 2300 and 2301; agreed mock-up: .kim/mockups/gym/offers/member.html): the whole phone, asking which card they have, which staff then check, or their postcode. The price is theirs once staff say yes. Who it is for, and what counts, is the host's.

<img class="cos-screen cos-screen-native" src="/screens/native-who-can.png" alt="native-who-can, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-who-can` |
| Files | `who-can-step.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)

Source: [blocks/native-who-can](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-who-can).
