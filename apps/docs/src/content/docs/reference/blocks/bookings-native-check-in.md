---
title: "bookings-native-check-in"
description: "The member's code to check in at the door (stage 96 step 9), opened from Account in the gym's app: the code to scan, its digits to type instead, and the way to the check-in PIN."
editUrl: false
---

The member's code to check in at the door (stage 96 step 9), opened from Account in the gym's app: the code to scan, its digits to type instead, and the way to the check-in PIN. Written by hand (ADR 1770). The code is the host's (`me.code`): it changes every 30 seconds, so it is asked for again when the host says (`refreshAt`), and the seconds until then are counted down here. The QR is drawn by the app (`Qr`, as the ticket's is). The line under the title is the member's next class today, from their bookings. With no signal the view says so (the code needs the host). Whether a PIN is set is not the host's to say yet (the Status), so the PIN row shows no state.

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
