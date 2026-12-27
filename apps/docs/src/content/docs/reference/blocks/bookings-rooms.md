---
title: "bookings-rooms"
description: "The rooms a member can book on a business's website, then their own bookings coming up."
editUrl: false
---

The rooms a member can book on a business's website, then their own bookings coming up. The same steps, words and answers as the phone app's. A page the site links to, and a section of My account for whoever has booked one.

<img class="cos-screen" src="/screens/bookings-rooms.png" alt="bookings-rooms, drawn with dummy data" width="720" height="577" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-rooms` |
| Files | `rooms.tsx`, `book-room.tsx`, `room-times.tsx`, `my-room.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [bookings-one-to-ones](/reference/blocks/bookings-one-to-ones/), [bookings-parts](/reference/blocks/bookings-parts/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item](/reference/blocks/ui-item/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [web-family](/reference/blocks/web-family/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`x.bookings.rooms`](/packs/bookings/tools/#rooms)
- [`x.bookings.roomTimes`](/packs/bookings/tools/#roomtimes)
- [`x.bookings.roomCheck`](/packs/bookings/tools/#roomcheck)
- [`x.bookings.bookRoom`](/packs/bookings/tools/#bookroom)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.myRooms`](/packs/bookings/tools/#myrooms)
- [`x.bookings.cancelRoom`](/packs/bookings/tools/#cancelroom)
- [`x.bookings.moveRoom`](/packs/bookings/tools/#moveroom)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)

Source: [packs/bookings/blocks/bookings-rooms](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-rooms).
