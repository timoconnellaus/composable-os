---
title: "bookings-native-check-in"
description: "The member's code to check in at the door, in the gym's app: a QR code that changes every 30 seconds, their next class today, and the PIN they can type at the tablet instead."
editUrl: false
---

The member's code to check in at the door, in the gym's app: a QR code that changes every 30 seconds, their next class today, and the PIN they can type at the tablet instead.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-check-in.png" alt="bookings-native-check-in, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-check-in` |
| Files | `my-code-view.tsx`, `pin-view.tsx`, `LICENSE` |
| Depends on | [bookings-native-parts](/reference/blocks/bookings-native-parts/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.code`](/reference/operations/me/#mecode)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`me.pin.set`](/reference/operations/me/#mepinset)

Source: [packs/bookings/blocks/bookings-native-check-in](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-check-in).
