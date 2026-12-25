---
title: "bookings-today"
description: "Today's classes on the Today page, still to run and done, for the front desk or the owner."
editUrl: false
---

Today's classes on the Today page, still to run and done, for the front desk or the owner.

<img class="cos-screen" src="/screens/bookings-today.png" alt="bookings-today, drawn with dummy data" width="1024" height="426" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-today` |
| Files | `today-classes.tsx`, `today-groups.ts`, `LICENSE` |
| Depends on | [ui-field](/reference/blocks/ui-field/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.dayLocations`](/packs/bookings/tools/#daylocations)

Source: [packs/bookings/blocks/bookings-today](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-today).
