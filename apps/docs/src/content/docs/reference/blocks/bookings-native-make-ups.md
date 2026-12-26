---
title: "bookings-native-make-ups"
description: "\"You have 2 make-ups."
editUrl: false
---

"You have 2 make-ups. Use one by Wed 31 Mar" on Home, under the next booking (stage 182): a row for the member and one for each child with a make-up to use, each opening what it can be used for. Nothing is drawn when nobody has one. No drawing shows it: it is made from the shared parts.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-make-ups.png" alt="bookings-native-make-ups, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-make-ups` |
| Files | `make-ups-part.tsx`, `make-ups-screen.tsx`, `LICENSE` |
| Depends on | [bookings-native-timetable](/reference/blocks/bookings-native-timetable/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.makeUps`](/packs/bookings/tools/#makeups)
- [`x.bookings.makeUpClasses`](/packs/bookings/tools/#makeupclasses)
- [`x.bookings.book`](/packs/bookings/tools/#book)

Source: [packs/bookings/blocks/bookings-native-make-ups](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-make-ups).
