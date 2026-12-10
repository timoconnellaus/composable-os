---
title: "bookings-staff-timetable"
description: "The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one day of it, 16465)."
editUrl: false
---

The staff timetable (stage 96 step 7): the week's classes, a band each for the morning and the afternoon and evening, drawn by the generated StaffTimetableView (frame 10150; on a phone, one day of it, 16465). Read from the host's day view, a day at a time. On the desk a class's chip opens its sheet (10589): who is booked and who waits, from the host's class list; a booked name pressed offers to move them (15580) or cancel their place (12948, the host decides whether it is late); the sheet books someone onto a full class's waitlist (14695) and cancels the class (13816). On a phone a chip opens the class list. How full a class is, whether a cancel is late and what a move or a booking may do are the host's; this shows its answers. Not designed yet (stage 96 step 7's Status): booking someone into a class with places (the desk does it, as before), who came to a done class ("13 of 14 came"), the gym's closed weeks.

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1280" height="487" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-staff-timetable` |
| Files | `timetable.tsx`, `timetable-view.tsx`, `LICENSE` |
| Depends on | [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-schedule](/reference/blocks/ui-schedule/), [ui-search-select](/reference/blocks/ui-search-select/), [ui-separator](/reference/blocks/ui-separator/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-week](/reference/blocks/ui-week/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.classList`](/packs/bookings/tools/#classlist)
- [`x.bookings.cancelFor`](/packs/bookings/tools/#cancelfor)
- [`x.bookings.move`](/packs/bookings/tools/#move)
- [`x.bookings.bookFor`](/packs/bookings/tools/#bookfor)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)
- [`x.bookings.cancelClass`](/packs/bookings/tools/#cancelclass)

Source: [packs/bookings/blocks/bookings-staff-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-staff-timetable).
