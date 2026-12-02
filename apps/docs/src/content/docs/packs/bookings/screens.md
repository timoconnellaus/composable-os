---
title: "Bookings: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `timetable` | Timetable | [bookings-staff-timetable](/reference/blocks/bookings-staff-timetable/) (`StaffTimetable`) | `bookings`, 5 | [day](/packs/bookings/tools/#day), [roster](/packs/bookings/tools/#roster) |   |
| `desk` | Book someone in | [bookings-desk](/reference/blocks/bookings-desk/) (`FrontDesk`) | `bookings`, 10 | [findPeople](/packs/bookings/tools/#findpeople), [bookFor](/packs/bookings/tools/#bookfor) |   |
| `classList` | Today's classes | [bookings-class-list](/reference/blocks/bookings-class-list/) (`TodayClassList`) | `bookings`, 20 | [roster](/packs/bookings/tools/#roster), [markAttended](/packs/bookings/tools/#markattended) | `bookings.class`, tab `bookings` |
| `today` | Up next | [bookings-class-list](/reference/blocks/bookings-class-list/) (`UpNext`) |   | [day](/packs/bookings/tools/#day), [roster](/packs/bookings/tools/#roster) |   |

## Blocks

Each drawn with dummy data.

### bookings-class-list

Web. Today's classes, for a coach and the front desk (stage 86 step 2; a day's-work screen, D1 to D5): how many are on and how many are still to come, then the classes in the order a person needs them: on now, next, and earlier today. [The block](/reference/blocks/bookings-class-list/).

<img class="cos-screen" src="/screens/bookings-class-list.png" alt="bookings-class-list, drawn with dummy data" width="720" height="1486" loading="lazy" decoding="async" />

### bookings-desk

Web. Book someone in, as a screen of its own (stage 86 step 2): the front desk's and a coach's way to put a name into a class. [The block](/reference/blocks/bookings-desk/).

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="354" loading="lazy" decoding="async" />

### bookings-drop-in

Web. Paying for one class on a gym's site (stage 31a step 8, a drop-in): the week's classes for a visitor, each with "Pay for this class". [The block](/reference/blocks/bookings-drop-in/).

<img class="cos-screen" src="/screens/bookings-drop-in.png" alt="bookings-drop-in, drawn with dummy data" width="720" height="700" loading="lazy" decoding="async" />

### bookings-native-class-list

Native. The coach's class list in the gym's app (stage 31a step 9, decision 10): today's classes, and for the one picked, who is booked, ticked, not come and waiting, with a button to tick each name, untick it, or mark them as not come. [The block](/reference/blocks/bookings-native-class-list/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-class-list.png" alt="bookings-native-class-list, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-timetable

Native. The timetable in the gym's app (stage 31a, decision 9): book and cancel with the membership or pass a member already holds. [The block](/reference/blocks/bookings-native-timetable/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-timetable.png" alt="bookings-native-timetable, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-staff-timetable

Web. The timetable, for staff (stage 86 step 2, U35: the calendar with its roll): a week of classes opening on today, each class a block at its time showing who takes it, where, and how many are booked against its places ("12 / 16"). [The block](/reference/blocks/bookings-staff-timetable/).

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1120" height="1255" loading="lazy" decoding="async" />

### bookings-timetable

Web. The timetable for a gym's site (stage 31a): the week's classes, and for a signed-in member a Book or Cancel button on each. [The block](/reference/blocks/bookings-timetable/).

<img class="cos-screen" src="/screens/bookings-timetable.png" alt="bookings-timetable, drawn with dummy data" width="720" height="775" loading="lazy" decoding="async" />
