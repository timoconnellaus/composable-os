---
title: "bookings-desk"
description: "The form that books someone into one class (stage 31a): a member on file, or someone new."
editUrl: false
---

The form that books someone into one class (stage 31a): a member on file, or someone new. The front desk uses it for any class of the day, and a class's list for a walk-in (stage 173), who is here now and is ticked in as well. The host's answers are shown as they come: who may be on file already, and what staff may go past, for whom.

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="782" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-desk` |
| Files | `book-in.tsx`, `desk.tsx`, `LICENSE` |
| Depends on | [bookings-parts](/reference/blocks/bookings-parts/), [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-let-past](/reference/blocks/ui-let-past/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.bookFor`](/packs/bookings/tools/#bookfor)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)
- [`person.birthDate.set`](/reference/operations/person/#personbirthdateset)
- [`person.ages`](/reference/operations/person/#personages)

Source: [packs/bookings/blocks/bookings-desk](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-desk).
