---
title: "bookings-coach-asks"
description: "What people asked about their coach (stage 174, ADR 2344), answered Yes or No on Today by whoever manages the coaches."
editUrl: false
---

What people asked about their coach (stage 174, ADR 2344), answered Yes or No on Today by whoever manages the coaches. No drawing has it: a row each, as those who asked for a place are. Whoever is asked not to have is told only that somebody else has more to answer, never who or what.

<img class="cos-screen" src="/screens/bookings-coach-asks.png" alt="bookings-coach-asks, drawn with dummy data" width="900" height="221" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-coach-asks` |
| Files | `today-coach-asks.tsx`, `person-coach.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.coachAsks`](/packs/bookings/tools/#coachasks)
- [`x.bookings.answerCoachAsk`](/packs/bookings/tools/#answercoachask)
- [`x.bookings.oneToOneSetup`](/packs/bookings/tools/#onetoonesetup)
- [`x.bookings.personCoach`](/packs/bookings/tools/#personcoach)
- [`x.bookings.personCoachSave`](/packs/bookings/tools/#personcoachsave)
- [`x.bookings.weeklyTimesFor`](/packs/bookings/tools/#weeklytimesfor)
- [`x.bookings.weeklyTimeStop`](/packs/bookings/tools/#weeklytimestop)

Source: [packs/bookings/blocks/bookings-coach-asks](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-coach-asks).
