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
| Files | `answer-place.ts`, `timetable-screen.tsx`, `timetable-view.tsx`, `filter-sheet.tsx`, `class-link.tsx`, `bookings-screen.tsx`, `cancel-booking.ts`, `late-cancel-sheet.tsx`, `classes-view.tsx`, `class-view.tsx`, `whos-going.tsx`, `repeat-parts.tsx`, `pay-with.tsx`, `time-row.tsx`, `LICENSE` |
| Depends on | [bookings-native-parts](/reference/blocks/bookings-native-parts/), [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-family](/reference/blocks/native-family/), [native-guests](/reference/blocks/native-guests/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.timetable`](/packs/bookings/tools/#timetable)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.payWith`](/packs/bookings/tools/#paywith)
- [`x.bookings.askPlace`](/packs/bookings/tools/#askplace)
- [`x.bookings.takeBackAsk`](/packs/bookings/tools/#takebackask)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.leaveWaitlist`](/packs/bookings/tools/#leavewaitlist)
- [`x.bookings.answerFreePlace`](/packs/bookings/tools/#answerfreeplace)
- [`x.bookings.tellMeIfPlaceOpens`](/packs/bookings/tools/#tellmeifplaceopens)
- [`x.bookings.repeatFor`](/packs/bookings/tools/#repeatfor)
- [`x.bookings.repeatSet`](/packs/bookings/tools/#repeatset)
- [`x.bookings.repeatSkip`](/packs/bookings/tools/#repeatskip)
- [`x.bookings.repeatStop`](/packs/bookings/tools/#repeatstop)
- [`x.bookings.repeatFollow`](/packs/bookings/tools/#repeatfollow)
- [`x.bookings.bookDates`](/packs/bookings/tools/#bookdates)
- [`x.bookings.joinLink`](/packs/bookings/tools/#joinlink)
- [`x.bookings.going`](/packs/bookings/tools/#going)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`x.bookings.withAdult`](/packs/bookings/tools/#withadult)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)
- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)

Source: [packs/bookings/blocks/bookings-native-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-timetable).
