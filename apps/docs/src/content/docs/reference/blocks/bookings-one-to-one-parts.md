---
title: "bookings-one-to-one-parts"
description: "What the pages of a one to one are built from, for a member on the website and for staff: a page with its way back, one choice of a few as tiles, one of a list as rows, and a day's start times."
editUrl: false
---

What the pages of a one to one are built from, for a member on the website and for staff: a page with its way back, one choice of a few as tiles, one of a list as rows, and a day's start times.

<img class="cos-screen" src="/screens/bookings-one-to-one-parts.png" alt="bookings-one-to-one-parts, drawn with dummy data" width="480" height="1212" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-one-to-one-parts` |
| Files | `parts.tsx`, `what-to-bring.tsx`, `class-gear.tsx`, `class-care.tsx`, `weekly-times.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.careOf`](/packs/bookings/tools/#careof)

Source: [packs/bookings/blocks/bookings-one-to-one-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-one-to-one-parts).
