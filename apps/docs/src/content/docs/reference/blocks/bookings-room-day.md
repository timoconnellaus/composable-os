---
title: "bookings-room-day"
description: "One day of the rooms at the desk: every room side by side on an hour scale, or one of them, with who has it, the classes in it and the times it is kept for something else."
editUrl: false
---

One day of the rooms at the desk: every room side by side on an hour scale, or one of them, with who has it, the classes in it and the times it is kept for something else. Follows the owner's drawing (.kim/mockups/gym/plans/gym.html, "Sauna"). A booking, a kept time or an empty one is pressed; "Block a time" and "Book someone in" open beside the day.

<img class="cos-screen" src="/screens/bookings-room-day.png" alt="bookings-room-day, drawn with dummy data" width="1280" height="808" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-room-day` |
| Files | `room-day.tsx`, `book-in.tsx`, `block-time.tsx`, `one-on-day.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [bookings-parts](/reference/blocks/bookings-parts/), [bookings-staff-timetable](/reference/blocks/bookings-staff-timetable/), [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-let-past](/reference/blocks/ui-let-past/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-search-select](/reference/blocks/ui-search-select/), [ui-select](/reference/blocks/ui-select/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.roomDay`](/packs/bookings/tools/#roomday)
- [`x.bookings.roomSlots`](/packs/bookings/tools/#roomslots)
- [`x.bookings.roomFor`](/packs/bookings/tools/#roomfor)
- [`x.bookings.roomMoveFor`](/packs/bookings/tools/#roommovefor)
- [`x.bookings.roomCancelFor`](/packs/bookings/tools/#roomcancelfor)
- [`x.bookings.roomPaid`](/packs/bookings/tools/#roompaid)
- [`x.bookings.gearPaid`](/packs/bookings/tools/#gearpaid)
- [`x.bookings.roomBlock`](/packs/bookings/tools/#roomblock)
- [`x.bookings.roomUnblock`](/packs/bookings/tools/#roomunblock)
- [`x.bookings.findPeople`](/packs/bookings/tools/#findpeople)

Source: [packs/bookings/blocks/bookings-room-day](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-room-day).
