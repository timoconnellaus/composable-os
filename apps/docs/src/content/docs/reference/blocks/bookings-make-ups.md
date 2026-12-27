---
title: "bookings-make-ups"
description: "A person's make-up classes, for the desk (stage 182), on their page beside what they have every week: each with its last day, what it can be used for and what it is in place of; add one, or take one off, with a reason."
editUrl: false
---

A person's make-up classes, for the desk (stage 182), on their page beside what they have every week: each with its last day, what it can be used for and what it is in place of; add one, or take one off, with a reason. No drawing shows this: it is made from the shared parts, as "Every week" beside it is. What a make-up pays for is the host's to say.

<img class="cos-screen" src="/screens/bookings-make-ups.png" alt="bookings-make-ups, drawn with dummy data" width="720" height="316" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-make-ups` |
| Files | `person-make-ups.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.makeUpsFor`](/packs/bookings/tools/#makeupsfor)
- [`x.bookings.makeUpGive`](/packs/bookings/tools/#makeupgive)
- [`x.bookings.makeUpTakeOff`](/packs/bookings/tools/#makeuptakeoff)

Source: [packs/bookings/blocks/bookings-make-ups](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-make-ups).
