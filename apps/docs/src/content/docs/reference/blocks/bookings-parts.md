---
title: "bookings-parts"
description: "Booking someone the host warned about (stage 146, ADR 2060): they are on hold, or it is outside what they can book."
editUrl: false
---

Booking someone the host warned about (stage 146, ADR 2060): they are on hold, or it is outside what they can book. Staff read the host's own sentence in orange, by the button it is about, say why, and book them anyway; the reason is kept on the booking. The desk and the week both use it.

<img class="cos-screen" src="/screens/bookings-parts.png" alt="bookings-parts, drawn with dummy data" width="1024" height="1319" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-parts` |
| Files | `book-anyway.tsx`, `class-sheet.tsx`, `website-bookings-desktop.tsx`, `website-bookings-phone.tsx`, `website-page.tsx`, `website-timetable-desktop.tsx`, `website-timetable-phone.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/bookings/blocks/bookings-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-parts).
