---
title: "bookings-check-in-code"
description: "The member's check-in code on the gym's website, for a member at the door without the app: a QR code that changes every 30 seconds."
editUrl: false
---

The member's check-in code on the gym's website, for a member at the door without the app: a QR code that changes every 30 seconds.

<img class="cos-screen" src="/screens/bookings-check-in-code.png" alt="bookings-check-in-code, drawn with dummy data" width="720" height="507" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-check-in-code` |
| Files | `my-code-view.tsx`, `LICENSE` |
| Depends on | [ui-page-layout](/reference/blocks/ui-page-layout/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.code`](/reference/operations/me/#mecode)

Source: [packs/bookings/blocks/bookings-check-in-code](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-check-in-code).
