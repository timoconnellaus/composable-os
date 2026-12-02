---
title: "bookings-staff-timetable"
description: "The timetable, for staff (stage 86 step 2, U35: the calendar with its roll): a week of classes opening on today, each class a block at its time showing who takes it, where, and how many are booked against its places (\"12 / 16\")."
editUrl: false
---

The timetable, for staff (stage 86 step 2, U35: the calendar with its roll): a week of classes opening on today, each class a block at its time showing who takes it, where, and how many are booked against its places ("12 / 16"). Pressing a class opens its roll in a sheet beside the week (U30). On a phone the week is a strip of days and the chosen day's classes as rows. A class's times are read in its own zone (ADR 0460); which classes exist, their places and counts are the host's day view, asked for the seven days shown.

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1120" height="1255" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-staff-timetable` |
| Files | `timetable.tsx`, `LICENSE` |
| Depends on | [bookings-class-list](/reference/blocks/bookings-class-list/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-week-calendar](/reference/blocks/ui-week-calendar/), [ui-work-row](/reference/blocks/ui-work-row/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.roster`](/packs/bookings/tools/#roster)
- [`x.bookings.markAttended`](/packs/bookings/tools/#markattended)
- [`x.bookings.undoAttended`](/packs/bookings/tools/#undoattended)
- [`x.bookings.markNoShow`](/packs/bookings/tools/#marknoshow)
- [`x.bookings.markAll`](/packs/bookings/tools/#markall)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)
- [`x.bookings.bookFor`](/packs/bookings/tools/#bookfor)
- [`x.bookings.returnUse`](/packs/bookings/tools/#returnuse)
- [`person.basics`](/reference/operations/person/#personbasics)

Source: [packs/bookings/blocks/bookings-staff-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-staff-timetable).
