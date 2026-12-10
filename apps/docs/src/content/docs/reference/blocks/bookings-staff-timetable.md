---
title: "bookings-staff-timetable"
description: "The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one day of it, 16465)."
editUrl: false
---

The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one day of it, 16465). Read from the host's day view, a day at a time; a class's chip opens its class list, "Book someone in" the desk, an empty week its class settings. How full a class is and whether it is done are the host's; this shows its answers in the class's own zone. Not designed yet (stage 96 step 7's Status): the class sheets drawn on the week (book, move, cancel; a chip opens the class list instead), and who came to a done class ("13 of 14 came": the day view gives places taken, not who came).

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1280" height="487" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-staff-timetable` |
| Files | `timetable.tsx`, `timetable-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-schedule](/reference/blocks/ui-schedule/), [ui-separator](/reference/blocks/ui-separator/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-week](/reference/blocks/ui-week/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)

Source: [packs/bookings/blocks/bookings-staff-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-staff-timetable).
