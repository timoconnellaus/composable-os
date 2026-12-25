---
title: "bookings-coaches"
description: "The coaches of a business on its website: everyone with a page, and each one's page."
editUrl: false
---

The coaches of a business on its website: everyone with a page, and each one's page. A page the site links to and a section of My account. A site that gives each coach an address of their own puts `CoachPageView` there, and gives the timetable `coachHref` so a class's coach links to it.

<img class="cos-screen" src="/screens/bookings-coaches.png" alt="bookings-coaches, drawn with dummy data" width="720" height="942" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-coaches` |
| Files | `coaches.tsx`, `coach-page.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [bookings-one-to-ones](/reference/blocks/bookings-one-to-ones/), [ui-avatar](/reference/blocks/ui-avatar/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-item](/reference/blocks/ui-item/) |
| Packages | `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.coaches`](/packs/bookings/tools/#coaches)
- [`x.bookings.coachPage`](/packs/bookings/tools/#coachpage)
- [`x.bookings.oneToOnes`](/packs/bookings/tools/#onetoones)
- [`x.bookings.oneToOneTimes`](/packs/bookings/tools/#onetoonetimes)
- [`x.bookings.oneToOneCheck`](/packs/bookings/tools/#onetoonecheck)
- [`x.bookings.bookOneToOne`](/packs/bookings/tools/#bookonetoone)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)

Source: [packs/bookings/blocks/bookings-coaches](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-coaches).
