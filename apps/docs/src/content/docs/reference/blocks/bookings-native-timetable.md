---
title: "bookings-native-timetable"
description: "Saying yes or no to a place that came free (stage 165), from its page on the phone: the two buttons and what a press does."
editUrl: false
---

Saying yes or no to a place that came free (stage 165), from its page on the phone: the two buttons and what a press does. Whether the place is still theirs is the host's answer. The timetable, the bookings list and the calendar share it.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-timetable.png" alt="bookings-native-timetable, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-timetable` |
| Files | `answer-place.ts`, `timetable-screen.tsx`, `timetable-view.tsx`, `filter-sheet.tsx`, `class-link.tsx`, `bookings-screen.tsx`, `cancel-booking.ts`, `classes-view.tsx`, `class-view.tsx`, `LICENSE` |
| Depends on | [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.timetable`](/packs/bookings/tools/#timetable)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.leaveWaitlist`](/packs/bookings/tools/#leavewaitlist)
- [`x.bookings.answerPlace`](/packs/bookings/tools/#answerplace)
- [`x.bookings.tellMeIfPlaceOpens`](/packs/bookings/tools/#tellmeifplaceopens)
- [`x.bookings.joinLink`](/packs/bookings/tools/#joinlink)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)

Source: [packs/bookings/blocks/bookings-native-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-timetable).
