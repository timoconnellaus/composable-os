---
title: "bookings-desk"
description: "The front desk, for staff (stage 31a): one day's classes, and booking someone into one, a member on file or a walk-in."
editUrl: false
---

The front desk, for staff (stage 31a): one day's classes, and booking someone into one, a member on file or a walk-in. Staff are not bound by the booking windows and limits or by "booked by staff only": the host says which of the business's rules a booking passes, and staff go on with "Book anyway". A class that was cancelled or is over, the places, one booking per person per class, what a booking spends and whether a walk-in is already on file are the host's, and this shows its answers. Someone outside the class's ages, or with no date of birth where it has them, is not booked at the first press (stage 144; agreed mock-up: .kim/mockups/gym/ages/gym.html, "Book someone in"): the host's sentence is shown in orange, and staff add the date or book them anyway. Someone on hold, or booked into what they are limited from, the same way, with a reason (stage 146).

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="782" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-desk` |
| Files | `desk.tsx`, `LICENSE` |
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
