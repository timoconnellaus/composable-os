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
| `timetable` | Timetable | [bookings-staff-timetable](/reference/blocks/bookings-staff-timetable/) (`StaffTimetable`) | `bookings`, 5 | [day](/packs/bookings/tools/#day) |   |
| `desk` | Front desk | [bookings-desk](/reference/blocks/bookings-desk/) (`FrontDesk`) | `bookings`, 10 | [findPeople](/packs/bookings/tools/#findpeople), [bookFor](/packs/bookings/tools/#bookfor) |   |
| `classList` | Class list | [bookings-class-list](/reference/blocks/bookings-class-list/) (`TodayClassList`) | `bookings`, 20 | [roster](/packs/bookings/tools/#roster), [markAttended](/packs/bookings/tools/#markattended) | `bookings.class`, tab `bookings` |
| `today` | Today's classes | [bookings-today](/reference/blocks/bookings-today/) (`TodayClasses`) |   | [day](/packs/bookings/tools/#day) |   |
| `settings` | Class settings | [bookings-settings](/reference/blocks/bookings-settings/) (`ClassSettings`) |   |  writes `bookings.classtype` |   |
| `classTypeRules` | Its own rules | [bookings-settings](/reference/blocks/bookings-settings/) (`ClassTypeRules`) |   |  writes `bookings.classtype` | `bookings.classtype`, tab `overview` |

## Blocks

Each drawn with dummy data.

### bookings-check-in-code

Web. The member's check-in code on the gym's website, for a member at the door without the app: a QR code that changes every 30 seconds. [The block](/reference/blocks/bookings-check-in-code/).

<img class="cos-screen" src="/screens/bookings-check-in-code.png" alt="bookings-check-in-code, drawn with dummy data" width="720" height="507" loading="lazy" decoding="async" />

### bookings-class-list

Web. A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked and who waits, drawn by the generated ClassListView. [The block](/reference/blocks/bookings-class-list/).

<img class="cos-screen" src="/screens/bookings-class-list.png" alt="bookings-class-list, drawn with dummy data" width="390" height="551" loading="lazy" decoding="async" />

### bookings-desk

Web. The front desk, for staff (stage 31a): one day's classes, and booking someone into one, a member on file or a walk-in. [The block](/reference/blocks/bookings-desk/).

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="782" loading="lazy" decoding="async" />

### bookings-drop-in

Web. Paying for one class on a gym's site (stage 31a step 8, a drop-in): the week's classes for a visitor, each with "Pay for this class". [The block](/reference/blocks/bookings-drop-in/).

<img class="cos-screen" src="/screens/bookings-drop-in.png" alt="bookings-drop-in, drawn with dummy data" width="720" height="700" loading="lazy" decoding="async" />

### bookings-native-calendar

Native. The Calendar tab of a gym's phone app (stage 142): the shared calendar (native-calendar), with class bookings opened on their own page. [The block](/reference/blocks/bookings-native-calendar/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-calendar.png" alt="bookings-native-calendar, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-check-in

Native. The member's code to check in at the door (stage 96 step 9), opened from Account in the gym's app: the code to scan, its digits to type instead, and the way to the check-in PIN. [The block](/reference/blocks/bookings-native-check-in/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-check-in.png" alt="bookings-native-check-in, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-class-list

Native. The coach's class list in the gym's app (stage 31a step 9, decision 10): today's classes, and for the one picked, who is booked, ticked, not come and waiting, with a button to tick each name, untick it, or mark them as not come. [The block](/reference/blocks/bookings-native-class-list/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-class-list.png" alt="bookings-native-class-list, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-member-app

Native. A gym's phone app for its members: the five tabs a member gets on the shared app shell (native-app): Home, Book, Calendar, Training and Account (ADR 2010, the owner's drawings in .kim/mockups/gym/five-tabs/; its screens under the tabs follow .kim/mockups/gym/members-app-two-themes/the-members-app.html). [The block](/reference/blocks/bookings-native-member-app/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-member-app.png" alt="bookings-native-member-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-parts

Native. A member's code to check in at the door: the code to scan, its digits to type instead, and when the next one comes. [The block](/reference/blocks/bookings-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-parts.png" alt="bookings-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-native-timetable

Native. The timetable in the gym's app (stage 31a, decision 9; stage 154: the days, the filter, cancelled classes, stand-ins and joining online; drawn by TimetableView, FilterSheet and ClassView, all written by hand to match the mock-ups the owner agreed, ADR 1770): book and cancel with the membership or pass a member already holds. [The block](/reference/blocks/bookings-native-timetable/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-timetable.png" alt="bookings-native-timetable, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### bookings-parts

Web. The parts the bookings screens share: the sheet a class opens in, and the website's page, timetable and bookings at phone and desktop widths. [The block](/reference/blocks/bookings-parts/).

<img class="cos-screen" src="/screens/bookings-parts.png" alt="bookings-parts, drawn with dummy data" width="1024" height="1319" loading="lazy" decoding="async" />

### bookings-screen-classes

Web. Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes. [The block](/reference/blocks/bookings-screen-classes/).

<img class="cos-screen" src="/screens/bookings-screen-classes.png" alt="bookings-screen-classes, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

### bookings-settings

Web. Class settings (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `set`): how classes are booked, as sentences in the order they happen: Booking, Cancelling, Waitlist, On the day. [The block](/reference/blocks/bookings-settings/).

<img class="cos-screen" src="/screens/bookings-settings.png" alt="bookings-settings, drawn with dummy data" width="1100" height="1717" loading="lazy" decoding="async" />

### bookings-staff-timetable

Web. The small card beside a class pressed on the desk's week (the owner, 2026-12-17): what is changed most, who coaches that date, without leaving the week. [The block](/reference/blocks/bookings-staff-timetable/).

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1280" height="808" loading="lazy" decoding="async" />

### bookings-timetable

Web. The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each. [The block](/reference/blocks/bookings-timetable/).

<img class="cos-screen" src="/screens/bookings-timetable.png" alt="bookings-timetable, drawn with dummy data" width="1280" height="792" loading="lazy" decoding="async" />

### bookings-today

Web. Today's classes on the Today page, still to run and done, for the front desk or the owner. [The block](/reference/blocks/bookings-today/).

<img class="cos-screen" src="/screens/bookings-today.png" alt="bookings-today, drawn with dummy data" width="1024" height="426" loading="lazy" decoding="async" />
