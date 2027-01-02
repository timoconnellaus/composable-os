---
title: "bookings-cover"
description: "Covering a coach who is away (stage 174, ADR 2346): who is away with people booked, then each booking with a coach who is free then and gives it."
editUrl: false
---

Covering a coach who is away (stage 174, ADR 2346): who is away with people booked, then each booking with a coach who is free then and gives it. Follows the owner's drawing (.kim/mockups/gym/coaching/, "cover-a-coach"). A day's-work screen. The drawing covers classes too: a class's cover is Rostering's own. Who is free, and who may be told, are the host's.

<img class="cos-screen" src="/screens/bookings-cover.png" alt="bookings-cover, drawn with dummy data" width="1000" height="580" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-cover` |
| Files | `cover.tsx`, `today-cover.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.coverNeeded`](/packs/bookings/tools/#coverneeded)
- [`x.bookings.coverBookings`](/packs/bookings/tools/#coverbookings)
- [`x.bookings.coverSave`](/packs/bookings/tools/#coversave)
- [`x.bookings.oneToOneSetup`](/packs/bookings/tools/#onetoonesetup)

Source: [packs/bookings/blocks/bookings-cover](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-cover).
