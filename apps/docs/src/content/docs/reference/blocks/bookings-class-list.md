---
title: "bookings-class-list"
description: "A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked and who waits (and who was asked about a place, and what they said), drawn by the generated ClassListView."
editUrl: false
---

A class's list, for its coach and the desk (stage 31a step 7; stage 96 step 7): who is booked and who waits (and who was asked about a place, and what they said), drawn by the generated ClassListView. On the class's own day it is the check-in: a box to tick each name, which the host answers (who ticked first when two coaches tick at once, whether the list is open yet). Nothing here shows what anyone paid with. "Health note" marks a yes on someone's current health form (stage 44, decision 18), with the line written for coaches under the name (stage 177): the host gives those two and never an answer. Not designed yet (stage 96 step 7's Status): choosing one of today's classes when the list is opened from the navigation, the host's answer after a tick, and the phone's cancel-class question (the button waits for it).

<img class="cos-screen" src="/screens/bookings-class-list.png" alt="bookings-class-list, drawn with dummy data" width="390" height="1013" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-class-list` |
| Files | `class-list.tsx`, `class-list-view.tsx`, `LICENSE` |
| Depends on | [bookings-misses](/reference/blocks/bookings-misses/), [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.roster`](/packs/bookings/tools/#roster)
- [`x.bookings.careOf`](/packs/bookings/tools/#careof)
- [`x.bookings.markAttended`](/packs/bookings/tools/#markattended)
- [`x.bookings.undoAttended`](/packs/bookings/tools/#undoattended)
- [`access.mine`](/reference/operations/access/#accessmine)
- [`x.bookings.missed`](/packs/bookings/tools/#missed)
- [`x.bookings.letOff`](/packs/bookings/tools/#letoff)

Source: [packs/bookings/blocks/bookings-class-list](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-class-list).
