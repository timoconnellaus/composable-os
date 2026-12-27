---
title: "bookings-timetable"
description: "The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each."
editUrl: false
---

The timetable for a gym's site (stage 31a; drawn by TimetableView, stage 96 step 8): the week's classes, and for a signed-in member a Book or Cancel button on each. A parent the gym linked to a child picks who they are booking for (ADR 0540); the child's own membership or pass pays. A member with nothing to spend on a class may pay for it instead (a drop-in, when the app passes `payReturnUrl`; web only). Whether booking is open, whether the gym books a class, the places left, whether a cancel is in time and what it spends are the host's: this shows its answers. What must be agreed to first (stage 44: a waiver, a health form, a new version to agree to again) is the host's answer too: when "Book" or "Pay" is refused with it, the documents are shown inline in the class's row (the web-agree block's step), then it is tried again. A child's are agreed to by the parent booking for them; a member a parent agrees for is told so. A class for some ages says so (stage 144), and needs a date of birth: with none held, it is asked for here, once, and the booking goes on. A child who needs an adult with them (stage 167) is asked which one is coming, and what the business asks to be ticked is ticked, the same way. A class's row opens it (stage 154): its facts, the choice of the room or online, the waitlist of a full one, the reason a cancelled one was, and the link of one joined online once it is open. The days, the filter and what the list says when it is empty are the phone app's too (useClassFinder); what is filtered is the host's to answer, and is kept in this browser. A waiter's class says where they are in line, or asks about a place that came free; a full one has a bell too, to be told when a place opens without joining (stage 165). What the designs do not draw yet keeps the old screen's way (stage 96 step 8, "not designed yet" in its Status): the host's answer after a press, the agreements step, and the cancel's question are shown around the view until the design editor draws them.

<img class="cos-screen" src="/screens/bookings-timetable.png" alt="bookings-timetable, drawn with dummy data" width="1280" height="930" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-timetable` |
| Files | `timetable.tsx`, `timetable-view.tsx`, `class-link.ts`, `my-bookings.tsx`, `my-bookings-view.tsx`, `weekly.tsx`, `make-ups.tsx`, `pay-with.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [bookings-parts](/reference/blocks/bookings-parts/), [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [ui-switch](/reference/blocks/ui-switch/), [ui-field](/reference/blocks/ui-field/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [web-pay](/reference/blocks/web-pay/), [web-family](/reference/blocks/web-family/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.timetable`](/packs/bookings/tools/#timetable)
- [`location.shown`](/reference/operations/location/#locationshown)
- [`x.bookings.mine`](/packs/bookings/tools/#mine)
- [`x.bookings.myMisses`](/packs/bookings/tools/#mymisses)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.bookings.book`](/packs/bookings/tools/#book)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.askPlace`](/packs/bookings/tools/#askplace)
- [`x.bookings.takeBackAsk`](/packs/bookings/tools/#takebackask)
- [`x.bookings.joinLink`](/packs/bookings/tools/#joinlink)
- [`x.bookings.cancel`](/packs/bookings/tools/#cancel)
- [`x.bookings.leaveWaitlist`](/packs/bookings/tools/#leavewaitlist)
- [`x.bookings.answerFreePlace`](/packs/bookings/tools/#answerfreeplace)
- [`x.bookings.tellMeIfPlaceOpens`](/packs/bookings/tools/#tellmeifplaceopens)
- [`x.bookings.buy`](/packs/bookings/tools/#buy)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`x.bookings.makeUps`](/packs/bookings/tools/#makeups)
- [`x.bookings.makeUpClasses`](/packs/bookings/tools/#makeupclasses)
- [`x.bookings.payWith`](/packs/bookings/tools/#paywith)
- [`x.bookings.repeats`](/packs/bookings/tools/#repeats)
- [`x.bookings.repeatFor`](/packs/bookings/tools/#repeatfor)
- [`x.bookings.repeatSet`](/packs/bookings/tools/#repeatset)
- [`x.bookings.repeatSkip`](/packs/bookings/tools/#repeatskip)
- [`x.bookings.repeatStop`](/packs/bookings/tools/#repeatstop)
- [`x.bookings.repeatFollow`](/packs/bookings/tools/#repeatfollow)
- [`x.bookings.changeOptions`](/packs/bookings/tools/#changeoptions)
- [`x.bookings.change`](/packs/bookings/tools/#change)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)

Source: [packs/bookings/blocks/bookings-timetable](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-timetable).
