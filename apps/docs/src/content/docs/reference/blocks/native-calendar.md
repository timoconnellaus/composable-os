---
title: "native-calendar"
description: "The Calendar tab (stage 142, ADR 2020): everything booked for the member and the children they act for, whichever pack it is: a month to press a day of, and the list under it by day."
editUrl: false
---

The Calendar tab (stage 142, ADR 2020): everything booked for the member and the children they act for, whichever pack it is: a month to press a day of, and the list under it by day. Written by hand from the shared phone parts, to match the drawing the owner agreed (.kim/mockups/gym/one-calendar/). It names no pack. What is booked is the host's one list (`me.calendar`); a pressed row opens the page its pack draws, by the entry's kind (`openers`), and one no pack draws opens with what the list knows of it. The app passes the openers in, since a pack's block imports no other pack's: &lt;CalendarScreen calendar={createCalendarHooks({ useQuery, useMutation }, api, keep)} openers={{ "bookings.booking": (opened) =&gt; &lt;BookingPage bookings={bookings} {...opened} /&gt; }} addToPhone={saveToPhoneCalendar} /&gt; With no signal it shows the last list the phone kept, and says from when.

<img class="cos-screen cos-screen-native" src="/screens/native-calendar.png" alt="native-calendar, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-calendar` |
| Files | `calendar-screen.tsx`, `calendar-view.tsx`, `entry-page.tsx`, `calendar-link.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.calendar`](/reference/operations/me/#mecalendar)
- [`me.calendarFeed.status`](/reference/operations/me/#mecalendarfeedstatus)
- [`me.calendarFeed.rotate`](/reference/operations/me/#mecalendarfeedrotate)
- [`me.calendarFeed.revoke`](/reference/operations/me/#mecalendarfeedrevoke)

Source: [blocks/native-calendar](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-calendar).
