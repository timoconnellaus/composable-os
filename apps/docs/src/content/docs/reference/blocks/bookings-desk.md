---
title: "bookings-desk"
description: "Book someone in, as a screen of its own (stage 86 step 2): the front desk's and a coach's way to put a name into a class."
editUrl: false
---

Book someone in, as a screen of its own (stage 86 step 2): the front desk's and a coach's way to put a name into a class. Type a name, see who is on file with what they hold, tap them, tap the class. The work is the `BookIn` part the class list's block holds, which a roll's sheet uses too, so booking someone in is the same wherever it is done.

<img class="cos-screen" src="/screens/bookings-desk.png" alt="bookings-desk, drawn with dummy data" width="720" height="354" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-desk` |
| Files | `desk.tsx`, `LICENSE` |
| Depends on | [bookings-class-list](/reference/blocks/bookings-class-list/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.day`](/packs/bookings/tools/#day)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)
- [`x.bookings.bookFor`](/packs/bookings/tools/#bookfor)
- [`x.bookings.returnUse`](/packs/bookings/tools/#returnuse)
- [`person.basics`](/reference/operations/person/#personbasics)

Source: [packs/bookings/blocks/bookings-desk](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-desk).
