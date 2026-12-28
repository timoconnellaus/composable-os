---
title: "bookings-staff-timetable"
description: "The small card beside a class pressed on the desk's week (the owner, 2026-12-17): what is changed most, who coaches that date, without leaving the week."
editUrl: false
---

The small card beside a class pressed on the desk's week (the owner, 2026-12-17): what is changed most, who coaches that date, without leaving the week. "Open class" opens the rest of it, who is booked and cancelling it, in the panel beside the week.

<img class="cos-screen" src="/screens/bookings-staff-timetable.png" alt="bookings-staff-timetable, drawn with dummy data" width="1280" height="808" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-staff-timetable` |
| Files | `class-card.tsx`, `class-details.tsx`, `class-on-the-day.tsx`, `classes.tsx`, `close-gym.tsx`, `hour-calendar.tsx`, `one-off.tsx`, `timetable-view.tsx`, `timetable.tsx`, `week-calendar.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [bookings-parts](/reference/blocks/bookings-parts/), [bookings-today](/reference/blocks/bookings-today/), [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-alert](/reference/blocks/ui-alert/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-let-past](/reference/blocks/ui-let-past/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-picker](/reference/blocks/ui-picker/), [ui-popover](/reference/blocks/ui-popover/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-schedule](/reference/blocks/ui-schedule/), [ui-search-select](/reference/blocks/ui-search-select/), [ui-select](/reference/blocks/ui-select/), [ui-separator](/reference/blocks/ui-separator/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-switch](/reference/blocks/ui-switch/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-week](/reference/blocks/ui-week/), [ui-weekly-times](/reference/blocks/ui-weekly-times/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.dayLocations`](/packs/bookings/tools/#daylocations)
- [`x.bookings.classList`](/packs/bookings/tools/#classlist)
- [`x.bookings.careOf`](/packs/bookings/tools/#careof)
- [`x.bookings.gearPaid`](/packs/bookings/tools/#gearpaid)
- [`settings.get`](/reference/operations/settings/#settingsget)
- [`x.bookings.cancelFor`](/packs/bookings/tools/#cancelfor)
- [`x.bookings.move`](/packs/bookings/tools/#move)
- [`x.bookings.bookFor`](/packs/bookings/tools/#bookfor)
- [`x.bookings.offerPlace`](/packs/bookings/tools/#offerplace)
- [`x.bookings.moveUpWaitlist`](/packs/bookings/tools/#moveupwaitlist)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)
- [`x.bookings.cancelClass`](/packs/bookings/tools/#cancelclass)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`x.bookings.streams`](/packs/bookings/tools/#streams)
- [`x.bookings.classAdd`](/packs/bookings/tools/#classadd)
- [`x.bookings.classTimes`](/packs/bookings/tools/#classtimes)
- [`x.bookings.classMove`](/packs/bookings/tools/#classmove)
- [`x.bookings.closeGym`](/packs/bookings/tools/#closegym)
- [`x.bookings.openGym`](/packs/bookings/tools/#opengym)
- [`record.create`](/reference/operations/record/#recordcreate)
- [`record.delete`](/reference/operations/record/#recorddelete)
- [`x.bookings.classOnce`](/packs/bookings/tools/#classonce)
- [`person.birthDate.set`](/reference/operations/person/#personbirthdateset)
- [`x.bookings.keepClass`](/packs/bookings/tools/#keepclass)
- [`x.bookings.classCoachAdd`](/packs/bookings/tools/#classcoachadd)
- [`x.bookings.classCoachRemove`](/packs/bookings/tools/#classcoachremove)

Source: [packs/bookings/blocks/bookings-staff-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-staff-timetable).
