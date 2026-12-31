---
title: "bookings-native-calendar"
description: "The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with class bookings opened on their own page."
editUrl: false
---

The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with class bookings opened on their own page. Other packs' pages are passed in `openers`, since a pack's block imports no other pack's; what none opens is still listed and opened with what the calendar knows of it. What a member has every week is in it too (stage 166): each week that has not opened yet, saying when it books itself, with a mark on all of them. The app gives it to the member app's `calendar` slot (ADR 2010): memberTabs({ …, calendar: calendarTab({ calendar, bookings, addToPhone }) })

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-calendar.png" alt="bookings-native-calendar, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-calendar` |
| Files | `calendar-tab.tsx`, `booking-page.tsx`, `change-page.tsx`, `week-page.tsx`, `LICENSE` |
| Depends on | [bookings-native-parts](/reference/blocks/bookings-native-parts/), [bookings-native-timetable](/reference/blocks/bookings-native-timetable/), [native-base](/reference/blocks/native-base/), [native-calendar](/reference/blocks/native-calendar/), [native-guests](/reference/blocks/native-guests/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.calendar`](/reference/operations/me/#mecalendar)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.leaveWaitlist`](/packs/bookings/tools/#leavewaitlist)
- [`x.bookings.answerFreePlace`](/packs/bookings/tools/#answerfreeplace)
- [`x.bookings.joinLink`](/packs/bookings/tools/#joinlink)
- [`x.bookings.going`](/packs/bookings/tools/#going)
- [`x.bookings.repeats`](/packs/bookings/tools/#repeats)
- [`x.bookings.repeatSet`](/packs/bookings/tools/#repeatset)
- [`x.bookings.repeatSkip`](/packs/bookings/tools/#repeatskip)
- [`x.bookings.repeatStop`](/packs/bookings/tools/#repeatstop)
- [`x.bookings.repeatFollow`](/packs/bookings/tools/#repeatfollow)
- [`x.bookings.changeOptions`](/packs/bookings/tools/#changeoptions)
- [`x.bookings.change`](/packs/bookings/tools/#change)
- [`x.bookings.withAdult`](/packs/bookings/tools/#withadult)
- [`x.bookings.setAdult`](/packs/bookings/tools/#setadult)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)
- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)

Source: [packs/bookings/blocks/bookings-native-calendar](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-calendar).
