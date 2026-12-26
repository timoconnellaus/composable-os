---
title: "programs-native-today"
description: "A member's training, for the mobile app (stage 41; its look stage 96 step 10): today's session said large (pressing it opens it, the app's navigation, `onOpen`), the rest of today's, the sessions still to come this week, and the way to their history and progress."
editUrl: false
---

A member's training, for the mobile app (stage 41; its look stage 96 step 10): today's session said large (pressing it opens it, the app's navigation, `onOpen`), the rest of today's, the sessions still to come this week, and the way to their history and progress. A session done or skipped is never the one said large: it is a row that says so, and still opens. The view is written by hand from the agreed mock-up (training-view.tsx; ADR 1770); this file holds its data: the host's reads (x.programs.today, the member's sessions through the seam, and x.programs.progress), nothing worked out here that the host decides. Sets logged in a session and not saved yet (no connection in the gym) are sent again when the app comes back or goes to the background (`useUnsavedSets`).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-today.png" alt="programs-native-today, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-today` |
| Files | `today-screen.tsx`, `training-view.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [programs-native-own](/reference/blocks/programs-native-own/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.today`](/packs/programs/tools/#today)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`x.programs.startsMine`](/packs/programs/tools/#startsmine)
- [`x.programs.keyDateSet`](/packs/programs/tools/#keydateset)

Source: [packs/programs/blocks/programs-native-today](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-today).
