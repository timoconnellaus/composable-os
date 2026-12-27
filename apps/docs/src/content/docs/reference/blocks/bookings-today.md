---
title: "bookings-today"
description: "Today's classes on the Today page, still to run and done, for the front desk or the owner."
editUrl: false
---

Today's classes on the Today page, still to run and done, for the front desk or the owner.

<img class="cos-screen" src="/screens/bookings-today.png" alt="bookings-today, drawn with dummy data" width="1024" height="536" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-today` |
| Files | `today-classes.tsx`, `today-groups.ts`, `place-asks.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-let-past](/reference/blocks/ui-let-past/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.dayLocations`](/packs/bookings/tools/#daylocations)
- [`x.bookings.placeAsks`](/packs/bookings/tools/#placeasks)
- [`x.bookings.answerPlace`](/packs/bookings/tools/#answerplace)

Source: [packs/bookings/blocks/bookings-today](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-today).
