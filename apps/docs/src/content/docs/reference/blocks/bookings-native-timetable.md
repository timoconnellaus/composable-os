---
title: "bookings-native-timetable"
description: "The timetable in the gym's app (stage 31a, decision 9; stage 154: the days, the filter, cancelled classes, stand-ins and joining online; drawn by TimetableView, FilterSheet and ClassView, all written by hand to match the mock-ups the owner agreed, ADR 1770): book and cancel with the membership or pass a member already holds."
editUrl: false
---

The timetable in the gym's app (stage 31a, decision 9; stage 154: the days, the filter, cancelled classes, stand-ins and joining online; drawn by TimetableView, FilterSheet and ClassView, all written by hand to match the mock-ups the owner agreed, ADR 1770): book and cancel with the membership or pass a member already holds. A member with nothing to spend is told so by the host, and its page then offers that one class by card, at the host's price, where the business takes cards in the app (stage 171, the native-pay block). Whether booking is open, the places left and whether a cancel is in time are the host's answers, shown as they come. A parent the gym linked to a child picks who they are booking for (ADR 0540); the child's own membership or pass pays. A booking goes through at the press and the list says so with its Undo; a cancel asks first, with what the host says it costs, and so does leaving a waitlist. An answer that comes back after the member has moved on never lands on another class: what was asked and what was refused are kept with the class they are about. What must be agreed to first (stage 44) is the host's answer too: when "Book class" is refused with it, the documents take the screen one by one (the native-agree block's step), and the last one's button books. A class that filled meanwhile says so on its page and offers its waitlist: agreeing never joins it for them. A member under 18 asks a parent or guardian instead (ADR 1900): the class's page says who it waits for, and after a while offers to ask again; no place is held, and they book it themselves once it is agreed to. A class for some ages needs a date of birth (stage 144): with none held, it is asked for on its own screen, once, and the booking goes on. What is filtered is the host's to answer, over every class in the days shown. The filter is kept on the phone. An online class's link is asked for only by whoever is booked, once it is open. Not designed yet, so the old screen's way stays: booking for a child. Not built: a class the membership does not cover (the host says so only when a booking is refused) and classes kept while there is no signal.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-timetable.png" alt="bookings-native-timetable, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-timetable` |
| Files | `timetable-screen.tsx`, `timetable-view.tsx`, `filter-sheet.tsx`, `class-link.tsx`, `bookings-screen.tsx`, `cancel-booking.ts`, `classes-view.tsx`, `class-view.tsx`, `LICENSE` |
| Depends on | [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.timetable`](/packs/bookings/tools/#timetable)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.leaveWaitlist`](/packs/bookings/tools/#leavewaitlist)
- [`x.bookings.joinLink`](/packs/bookings/tools/#joinlink)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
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

Source: [packs/bookings/blocks/bookings-native-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-timetable).
