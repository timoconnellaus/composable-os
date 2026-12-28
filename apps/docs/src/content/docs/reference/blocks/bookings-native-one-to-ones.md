---
title: "bookings-native-one-to-ones"
description: "One to ones on a gym's phone app: what a member can book, under Book."
editUrl: false
---

One to ones on a gym's phone app: what a member can book, under Book. Follows the owner's drawing (.kim/mockups/gym/coaching/, "book-a-coach" and "cancel-late"). The app puts it on Book beside the classes, and the page of one already booked on Calendar (calendar-opener.tsx): const oneToOnes = useOneToOnesPart({ bookings, agreements, mediaUrl, pay }); memberTabs({ …, book: oneToOnes ? [oneToOnes] : [], calendar: calendarTab({ …, openers }) }) A business that offers customers none has no such switch at all.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-one-to-ones.png" alt="bookings-native-one-to-ones, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-one-to-ones` |
| Files | `one-to-ones-part.tsx`, `book-one-to-one.tsx`, `my-one-to-one.tsx`, `choices.tsx`, `for-two.tsx`, `coaching.tsx`, `calendar-opener.tsx`, `page.tsx`, `LICENSE` |
| Depends on | [bookings-native-parts](/reference/blocks/bookings-native-parts/), [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-family](/reference/blocks/native-family/), [native-calendar](/reference/blocks/native-calendar/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`x.bookings.oneToOnes`](/packs/bookings/tools/#onetoones)
- [`x.bookings.oneToOneTimes`](/packs/bookings/tools/#onetoonetimes)
- [`x.bookings.oneToOneCheck`](/packs/bookings/tools/#onetoonecheck)
- [`x.bookings.bookOneToOne`](/packs/bookings/tools/#bookonetoone)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.myOneToOnes`](/packs/bookings/tools/#myonetoones)
- [`x.bookings.cancelOneToOne`](/packs/bookings/tools/#cancelonetoone)
- [`x.bookings.moveOneToOne`](/packs/bookings/tools/#moveonetoone)
- [`x.bookings.coaches`](/packs/bookings/tools/#coaches)
- [`x.bookings.myCoach`](/packs/bookings/tools/#mycoach)
- [`x.bookings.askAboutCoach`](/packs/bookings/tools/#askaboutcoach)
- [`x.bookings.takeBackCoachAsk`](/packs/bookings/tools/#takebackcoachask)
- [`x.bookings.myWeeklyTimes`](/packs/bookings/tools/#myweeklytimes)
- [`x.bookings.stopWeeklyTime`](/packs/bookings/tools/#stopweeklytime)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)

Source: [packs/bookings/blocks/bookings-native-one-to-ones](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-one-to-ones).
