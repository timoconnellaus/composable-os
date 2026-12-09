---
title: "bookings-native-parts"
description: "A member's code to check in at the door: the code to scan, its digits to type instead, and when the next one comes."
editUrl: false
---

A member's code to check in at the door: the code to scan, its digits to type instead, and when the next one comes. Written by hand from the gym file's drawing (design/apps/gym.figcraft, "CheckInCode"): the pattern is a QR code, which the app draws (for example with `react-native-qrcode-svg`), as the ticket's is (ticketing-native-ticket), so this block needs no package for it.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-parts.png" alt="bookings-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-parts` |
| Files | `check-in-code.tsx`, `gym-member-app.tsx`, `hero.tsx`, `kiosk.tsx`, `assets/bee9d0edb11b05b0.png`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/bookings/blocks/bookings-native-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-parts).
