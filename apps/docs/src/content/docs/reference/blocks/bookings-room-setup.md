---
title: "bookings-room-setup"
description: "Rooms, set up by staff under Class settings: each room there is, what it is for, when it is open and how much it is booked."
editUrl: false
---

Rooms, set up by staff under Class settings: each room there is, what it is for, when it is open and how much it is booked. Pressing one opens it to change (edit.tsx). Follows the owner's drawing (.kim/mockups/gym/plans/gym.html, "Rooms"). Which plans include a room is the Memberships pack's to say, asked only where it is installed.

<img class="cos-screen" src="/screens/bookings-room-setup.png" alt="bookings-room-setup, drawn with dummy data" width="1180" height="446" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-room-setup` |
| Files | `setup.tsx`, `edit.tsx`, `prices.tsx`, `draft.ts`, `preview.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-needs-pick](/reference/blocks/ui-needs-pick/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-picker](/reference/blocks/ui-picker/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-weekly-times](/reference/blocks/ui-weekly-times/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.roomSetup`](/packs/bookings/tools/#roomsetup)
- [`x.bookings.roomSave`](/packs/bookings/tools/#roomsave)
- [`needs.choices`](/reference/operations/needs/#needschoices)
- [`openingHours.get`](/reference/operations/openinghours/#openinghoursget)
- [`openingHours.set`](/reference/operations/openinghours/#openinghoursset)

Source: [packs/bookings/blocks/bookings-room-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-room-setup).
