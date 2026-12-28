---
title: "bookings-one-to-ones"
description: "One to ones on a business's website, for a signed-in member: what can be booked, then their own coming up."
editUrl: false
---

One to ones on a business's website, for a signed-in member: what can be booked, then their own coming up. The same steps, words and answers as the phone app's. A page the site links to, and a section of My account for whoever has booked something.

<img class="cos-screen" src="/screens/bookings-one-to-ones.png" alt="bookings-one-to-ones, drawn with dummy data" width="720" height="798" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-one-to-ones` |
| Files | `one-to-ones.tsx`, `book-one-to-one.tsx`, `for-two.tsx`, `my-one-to-one.tsx`, `coaching.tsx`, `LICENSE` |
| Depends on | [bookings-one-to-one-parts](/reference/blocks/bookings-one-to-one-parts/), [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-select](/reference/blocks/ui-select/), [ui-switch](/reference/blocks/ui-switch/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [web-family](/reference/blocks/web-family/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`location.shown`](/reference/operations/location/#locationshown)
- [`x.bookings.oneToOnes`](/packs/bookings/tools/#onetoones)
- [`x.bookings.oneToOneTimes`](/packs/bookings/tools/#onetoonetimes)
- [`x.bookings.oneToOneCheck`](/packs/bookings/tools/#onetoonecheck)
- [`x.bookings.bookOneToOne`](/packs/bookings/tools/#bookonetoone)
- [`x.bookings.whatToBring`](/packs/bookings/tools/#whattobring)
- [`x.bookings.changeGear`](/packs/bookings/tools/#changegear)
- [`x.bookings.myOneToOnes`](/packs/bookings/tools/#myonetoones)
- [`x.bookings.cancelOneToOne`](/packs/bookings/tools/#cancelonetoone)
- [`x.bookings.moveOneToOne`](/packs/bookings/tools/#moveonetoone)
- [`x.bookings.coaches`](/packs/bookings/tools/#coaches)
- [`x.bookings.myCoach`](/packs/bookings/tools/#mycoach)
- [`x.bookings.askAboutCoach`](/packs/bookings/tools/#askaboutcoach)
- [`x.bookings.takeBackCoachAsk`](/packs/bookings/tools/#takebackcoachask)
- [`x.bookings.myWeeklyTimes`](/packs/bookings/tools/#myweeklytimes)
- [`x.bookings.stopWeeklyTime`](/packs/bookings/tools/#stopweeklytime)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)

Source: [packs/bookings/blocks/bookings-one-to-ones](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-one-to-ones).
