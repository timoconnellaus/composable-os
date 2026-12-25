---
title: "bookings-timetable"
description: "The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each."
editUrl: false
---

The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each. A parent the gym linked to a child picks who they are booking for (ADR 0540); the child's own membership or pass pays. A member with nothing to spend on a class may pay for it instead (a drop-in, when the app passes `payReturnUrl`; web only). Whether booking is open, whether the gym books a class, the places left, whether a cancel is in time and what it spends are the host's: this shows its answers. What must be agreed to first (stage 44: a waiver, a health form, a new version to agree to again) is the host's answer too: when "Book" or "Pay" is refused with it, the documents are shown inline in the class's row (the web-agree block's step), then it is tried again. A child's are agreed to by the parent booking for them; a member a parent agrees for is told so. A class for some ages says so (stage 144), and needs a date of birth: with none held, it is asked for here, once, and the booking goes on. A class's row opens its dialog (26969: Book), or for a full class the waitlist's (26648: Join the waitlist, the host's book with its waitlist). What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed yet" in its Status): the Booking-for choice, the host's answer after a press, the agreements step, and the cancel's question are shown around the view until the design editor draws them.

<img class="cos-screen" src="/screens/bookings-timetable.png" alt="bookings-timetable, drawn with dummy data" width="1280" height="830" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-timetable` |
| Files | `timetable.tsx`, `timetable-view.tsx`, `my-bookings.tsx`, `my-bookings-view.tsx`, `weekly.tsx`, `LICENSE` |
| Depends on | [bookings-parts](/reference/blocks/bookings-parts/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-switch](/reference/blocks/ui-switch/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [web-pay](/reference/blocks/web-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.timetable`](/packs/bookings/tools/#timetable)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.buy`](/packs/bookings/tools/#buy)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`x.bookings.repeats`](/packs/bookings/tools/#repeats)
- [`x.bookings.repeatFor`](/packs/bookings/tools/#repeatfor)
- [`x.bookings.repeatSet`](/packs/bookings/tools/#repeatset)
- [`x.bookings.repeatSkip`](/packs/bookings/tools/#repeatskip)
- [`x.bookings.repeatStop`](/packs/bookings/tools/#repeatstop)
- [`x.bookings.repeatFollow`](/packs/bookings/tools/#repeatfollow)
- [`x.bookings.changeOptions`](/packs/bookings/tools/#changeoptions)
- [`x.bookings.change`](/packs/bookings/tools/#change)

Source: [packs/bookings/blocks/bookings-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-timetable).
