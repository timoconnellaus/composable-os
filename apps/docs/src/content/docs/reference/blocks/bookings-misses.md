---
title: "bookings-misses"
description: "Bookings to sort (stage 164; the mock-up .kim/mockups/gym/classes, `sort` and `sort-off`): the late cancels and no-shows of the last days with what each cost, and \"Let off\"."
editUrl: false
---

Bookings to sort (stage 164; the mock-up .kim/mockups/gym/classes, `sort` and `sort-off`): the late cancels and no-shows of the last days with what each cost, and "Let off". A day's-work screen. The drawing's Waitlists beside it belongs to the waitlist's own piece.

<img class="cos-screen" src="/screens/bookings-misses.png" alt="bookings-misses, drawn with dummy data" width="1100" height="487" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-misses` |
| Files | `to-sort.tsx`, `person-misses.tsx`, `class-misses.tsx`, `miss-rows.tsx`, `let-off.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`access.mine`](/reference/operations/access/#accessmine)
- [`x.bookings.missed`](/packs/bookings/tools/#missed)
- [`x.bookings.letOff`](/packs/bookings/tools/#letoff)

Source: [packs/bookings/blocks/bookings-misses](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-misses).
