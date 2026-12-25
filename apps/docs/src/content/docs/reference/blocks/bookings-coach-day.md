---
title: "bookings-coach-day"
description: "A coach's own one to ones today, on their phone."
editUrl: false
---

A coach's own one to ones today, on their phone. Follows the owner's drawing (.kim/mockups/gym/coaching/, "a-coachs-day"): the day in order with what is done, one opened, marked done or not come, then the same client's next. The host lists only the signed-in person's own; whether one may be marked yet, and what pays for the next, are its answers.

<img class="cos-screen" src="/screens/bookings-coach-day.png" alt="bookings-coach-day, drawn with dummy data" width="720" height="392" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-coach-day` |
| Files | `coach-day.tsx`, `one-session.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.coachOneToOnes`](/packs/bookings/tools/#coachonetoones)
- [`x.bookings.coachOneToOne`](/packs/bookings/tools/#coachonetoone)
- [`x.bookings.coachMark`](/packs/bookings/tools/#coachmark)
- [`x.bookings.coachTimes`](/packs/bookings/tools/#coachtimes)
- [`x.bookings.coachBookNext`](/packs/bookings/tools/#coachbooknext)

Source: [packs/bookings/blocks/bookings-coach-day](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-coach-day).
