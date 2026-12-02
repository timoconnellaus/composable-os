---
title: "bookings-class-list"
description: "Today's classes, for a coach and the front desk (stage 86 step 2; a day's-work screen, D1 to D5): how many are on and how many are still to come, then the classes in the order a person needs them: on now, next, and earlier today."
editUrl: false
---

Today's classes, for a coach and the front desk (stage 86 step 2; a day's-work screen, D1 to D5): how many are on and how many are still to come, then the classes in the order a person needs them: on now, next, and earlier today. Each row is two lines (its time and name; who takes it and where) with how full it is at the end, and opens its roll in a sheet beside the list (U30). On a class's own page the screen is that class's roll. `UpNext` is the same list cut for the top of Today: a coach's own classes and shifts, the one on now and the next ones first; an owner, who coaches none, sees the gym's. Which classes a person may open, when a roll opens and what a tick does are the host's.

<img class="cos-screen" src="/screens/bookings-class-list.png" alt="bookings-class-list, drawn with dummy data" width="720" height="1486" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-class-list` |
| Files | `class-list.tsx`, `class-row.tsx`, `roll.tsx`, `book-in.tsx`, `words.ts`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-row-action](/reference/blocks/ui-row-action/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-switch](/reference/blocks/ui-switch/), [ui-tick](/reference/blocks/ui-tick/), [ui-work-row](/reference/blocks/ui-work-row/) |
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

Source: [packs/bookings/blocks/bookings-class-list](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-class-list).
