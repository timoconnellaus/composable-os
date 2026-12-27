---
title: "bookings-weekly"
description: "Who has a class every week, for the desk (stage 166): on a class's page, the people booked into it each week in the order the host books them, with a way to add someone; on a person's page, what they have every week."
editUrl: false
---

Who has a class every week, for the desk (stage 166): on a class's page, the people booked into it each week in the order the host books them, with a way to add someone; on a person's page, what they have every week. No drawing shows these: they are made from the shared parts, as the class list beside them is. Whether each week can be booked is the host's to say, by the person's own rules.

<img class="cos-screen" src="/screens/bookings-weekly.png" alt="bookings-weekly, drawn with dummy data" width="720" height="432" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-weekly` |
| Files | `weekly-staff.tsx`, `LICENSE` |
| Depends on | [bookings-parts](/reference/blocks/bookings-parts/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-search-select](/reference/blocks/ui-search-select/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.repeatsFor`](/packs/bookings/tools/#repeatsfor)
- [`x.bookings.repeatSetFor`](/packs/bookings/tools/#repeatsetfor)
- [`x.bookings.repeatStopFor`](/packs/bookings/tools/#repeatstopfor)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)

Source: [packs/bookings/blocks/bookings-weekly](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-weekly).
