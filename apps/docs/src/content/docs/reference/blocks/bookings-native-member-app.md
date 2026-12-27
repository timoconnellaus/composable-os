---
title: "bookings-native-member-app"
description: "A gym's phone app for its members: the five tabs a member gets on the shared app shell (native-app): Home, Book, Calendar, Training and Account (ADR 2010, the owner's drawings in .kim/mockups/gym/five-tabs/; its screens under the tabs follow .kim/mockups/gym/members-app-two-themes/the-members-app.html)."
editUrl: false
---

A gym's phone app for its members: the five tabs a member gets on the shared app shell (native-app): Home, Book, Calendar, Training and Account (ADR 2010, the owner's drawings in .kim/mockups/gym/five-tabs/; its screens under the tabs follow .kim/mockups/gym/members-app-two-themes/the-members-app.html). The app signs the member in, makes the hooks, joins the packs and starts the shell: const tabs = useMemo(() =&gt; memberTabs({ training: &lt;TrainingTab … /&gt;, bookings, … }), […]); &lt;AppShell session={session} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} /&gt; A pack's block imports no other pack's, so the app passes in what other packs put on a tab: home cards and sections under the next booking (the Content pack's news) book what can be booked beside classes (one to ones, rooms), up to two calendar the Calendar tab's screen, in place of the member's bookings training the Training tab's screen (the Programs pack's `TrainingTab`) chats the way to Chats across from Home's title, and the screen it opens trainingParts cards and sections under the training (a member's levels) What must be agreed to before a booking is agreed to on the way to it, from "Book class" (agreed mock-ups: .kim/mockups/gym/agree-before-booking/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-member-app.png" alt="bookings-native-member-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-member-app` |
| Files | `member-app.tsx`, `home-screen.tsx`, `book-tab.tsx`, `house-rules-screen.tsx`, `LICENSE` |
| Depends on | [bookings-native-check-in](/reference/blocks/bookings-native-check-in/), [bookings-native-make-ups](/reference/blocks/bookings-native-make-ups/), [bookings-native-parts](/reference/blocks/bookings-native-parts/), [bookings-native-timetable](/reference/blocks/bookings-native-timetable/), [native-account](/reference/blocks/native-account/), [native-app](/reference/blocks/native-app/), [native-base](/reference/blocks/native-base/), [native-locations](/reference/blocks/native-locations/), [native-get-in](/reference/blocks/native-get-in/), [native-opening-hours](/reference/blocks/native-opening-hours/) |
| Packages | `@composable-os/pack-bookings`, `lucide-react-native`, `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.houseRules`](/packs/bookings/tools/#houserules)
- [`x.bookings.myMisses`](/packs/bookings/tools/#mymisses)

Source: [packs/bookings/blocks/bookings-native-member-app](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-member-app).
