---
title: "bookings-native-member-app"
description: "A gym's phone app for its members (agreed mock-up: .kim/mockups/gym/members-app-two-themes/the-members-app.html): the four tabs a member gets on the shared app shell (native-app)."
editUrl: false
---

A gym's phone app for its members (agreed mock-up: .kim/mockups/gym/members-app-two-themes/the-members-app.html): the four tabs a member gets on the shared app shell (native-app). Training, Classes, Bookings and Account. Training is the Programs pack's screen, which the app passes in. The app signs the member in, makes the hooks and starts the shell: const tabs = useMemo(() =&gt; memberTabs({ training: &lt;TrainingTab … /&gt;, bookings, … }), […]); &lt;AppShell session={session} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} /&gt; What must be agreed to before a booking is agreed to on the way to it, from "Book class" (agreed mock-ups: .kim/mockups/gym/agree-before-booking/).

<img class="cos-screen cos-screen-native" src="/screens/bookings-native-member-app.png" alt="bookings-native-member-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-native-member-app` |
| Files | `member-app.tsx`, `LICENSE` |
| Depends on | [bookings-native-check-in](/reference/blocks/bookings-native-check-in/), [bookings-native-parts](/reference/blocks/bookings-native-parts/), [bookings-native-timetable](/reference/blocks/bookings-native-timetable/), [native-account](/reference/blocks/native-account/), [native-app](/reference/blocks/native-app/), [native-opening-hours](/reference/blocks/native-opening-hours/) |
| Packages | `@composable-os/pack-bookings`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/bookings/blocks/bookings-native-member-app](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-native-member-app).
