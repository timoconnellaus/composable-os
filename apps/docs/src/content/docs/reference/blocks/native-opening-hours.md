---
title: "native-opening-hours"
description: "Opening hours for a customer's phone app (stage 145, ADR 2050): whether the business is open now and whether someone is on, the usual week, each room that keeps hours of its own, and the special days coming up."
editUrl: false
---

Opening hours for a customer's phone app (stage 145, ADR 2050): whether the business is open now and whether someone is on, the usual week, each room that keeps hours of its own, and the special days coming up. Opened from Account. Agreed drawing: .kim/mockups/gym/opening-hours/index.html, screen 6. The host answers all of it (`openingHours.now`); this puts it in words and works nothing out. It reads again when the next change comes, so a screen left open does not go on saying "Open".

<img class="cos-screen cos-screen-native" src="/screens/native-opening-hours.png" alt="native-opening-hours, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-opening-hours` |
| Files | `opening-hours-screen.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`openingHours.now`](/reference/operations/openinghours/#openinghoursnow)

Source: [blocks/native-opening-hours](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-opening-hours).
