---
title: "bookings-free-class"
description: "A free first class on a business's site (stage 187, ADR 2470): somebody who has never been picks a class, says who they are, and is booked."
editUrl: false
---

A free first class on a business's site (stage 187, ADR 2470): somebody who has never been picks a class, says who they are, and is booked. No card is asked for. Which classes, how many places go free, who is new and the booking are the host's: this shows its answers. What a visitor types is held in memory until it is sent, and nowhere after. Mock-up: .kim/mockups/gym/members-website/free-class-phone.html. A visitor's Turnstile token comes from the widget the app passes as `Turnstile` (the block loads no script of its own).

<img class="cos-screen" src="/screens/bookings-free-class.png" alt="bookings-free-class, drawn with dummy data" width="720" height="694" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-free-class` |
| Files | `free-class.tsx`, `LICENSE` |
| Depends on | [ui-birth-date](/reference/blocks/ui-birth-date/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.freeClasses`](/packs/bookings/tools/#freeclasses)
- [`x.bookings.bookFree`](/packs/bookings/tools/#bookfree)

Source: [packs/bookings/blocks/bookings-free-class](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-free-class).
