---
title: "bookings-native-coaches"
description: "The coaches of a gym on its phone app: a row on Home that opens the list of them, and each one's page, which a class and a one to one open too."
editUrl: false
---

The coaches of a gym on its phone app: a row on Home that opens the list of them, and each one's page, which a class and a one to one open too. The app asks once whether there are any: const coaches = useCoachPages({ bookings, agreements, mediaUrl }); memberTabs({ …, coaches, home: [newsPart(…), ...coachesParts(coaches)] }) A gym that has turned these pages off has no row, and a class says its coach's name as before.

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-coaches.png" alt="bookings-native-coaches, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-coaches` |
| Files | `coaches-part.tsx`, `coach-page.tsx`, `LICENSE` |
| Depends on | [bookings-native-one-to-ones](/reference/blocks/bookings-native-one-to-ones/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.coaches`](/packs/bookings/tools/#coaches)
- [`x.bookings.coachPage`](/packs/bookings/tools/#coachpage)
- [`x.bookings.oneToOnes`](/packs/bookings/tools/#onetoones)
- [`x.bookings.oneToOneTimes`](/packs/bookings/tools/#onetoonetimes)
- [`x.bookings.oneToOneCheck`](/packs/bookings/tools/#onetoonecheck)
- [`x.bookings.bookOneToOne`](/packs/bookings/tools/#bookonetoone)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)

Source: [packs/bookings/blocks/bookings-native-coaches](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-coaches).
