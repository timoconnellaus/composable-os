---
title: "native-birth-date"
description: "A date of birth asked for in place, for the mobile app (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/member.html): the whole phone, when the host refused a booking for want of one (`birth_date_needed`)."
editUrl: false
---

A date of birth asked for in place, for the mobile app (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/member.html): the whole phone, when the host refused a booking for want of one (`birth_date_needed`). The member gives their own, or their child's, once, on the day, month and year wheels; then the booking is tried again. What was chosen is in this component's memory only. Who may give whose, and what the ages then say, are the host's.

<img class="cos-screen cos-screen-native" src="/screens/native-birth-date.png" alt="native-birth-date, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-birth-date` |
| Files | `birth-date-step.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)

Source: [blocks/native-birth-date](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-birth-date).
