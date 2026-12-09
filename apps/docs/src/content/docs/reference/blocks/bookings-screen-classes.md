---
title: "bookings-screen-classes"
description: "Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes."
editUrl: false
---

Today's classes on a wall screen (stage 83 step 5; decision 17): from the booking system's timetable as last loaded from a file (`x.bookings.screenClasses`), not this pack's classes. As the first gym's TV lists them: up to six from the first not yet over, each its start time, name and coach's first name; the one on now and the next stand out, those over are dimmed, and once all are over the last few with "That's all for today". Never who is booked, nor places left.

<img class="cos-screen" src="/screens/bookings-screen-classes.png" alt="bookings-screen-classes, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-screen-classes` |
| Files | `classes.tsx`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/) |
| Packages | `@composable-os/client`, `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.screenClasses`](/packs/bookings/tools/#screenclasses)

Source: [packs/bookings/blocks/bookings-screen-classes](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-screen-classes).
