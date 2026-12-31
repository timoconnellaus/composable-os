---
title: "bookings-native-rooms"
description: "The rooms a member can book on a gym's phone app: a sauna, a recovery room, a court."
editUrl: false
---

The rooms a member can book on a gym's phone app: a sauna, a recovery room, a court. Follows the owner's drawing (.kim/mockups/gym/plans/member.html, "book" then Rooms, and "room"). The app puts it on Book beside the classes, and the page of one already booked on Calendar (calendar-opener.tsx): const rooms = useRoomsPart({ bookings, agreements, mediaUrl, pay }); memberTabs({ …, book: rooms ? [rooms] : [], calendar: calendarTab({ …, openers }) }) A business with no room open to customers has no such switch at all.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-rooms.png" alt="bookings-native-rooms, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-rooms` |
| Files | `rooms-part.tsx`, `room-card.tsx`, `book-room.tsx`, `room-times.tsx`, `my-room.tsx`, `calendar-opener.tsx`, `LICENSE` |
| Depends on | [bookings-native-one-to-ones](/reference/blocks/bookings-native-one-to-ones/), [bookings-native-parts](/reference/blocks/bookings-native-parts/), [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-calendar](/reference/blocks/native-calendar/), [native-family](/reference/blocks/native-family/), [native-guests](/reference/blocks/native-guests/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`x.bookings.rooms`](/packs/bookings/tools/#rooms)
- [`x.bookings.roomTimes`](/packs/bookings/tools/#roomtimes)
- [`x.bookings.roomCheck`](/packs/bookings/tools/#roomcheck)
- [`x.bookings.bookRoom`](/packs/bookings/tools/#bookroom)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.myRooms`](/packs/bookings/tools/#myrooms)
- [`x.bookings.cancelRoom`](/packs/bookings/tools/#cancelroom)
- [`x.bookings.moveRoom`](/packs/bookings/tools/#moveroom)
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
- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)

Source: [packs/bookings/blocks/bookings-native-rooms](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-rooms).
