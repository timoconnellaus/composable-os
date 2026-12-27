---
title: "programs-native-training"
description: "The Training tab of a gym's phone app (agreed mock-ups: .kim/mockups/gym/members-app-two-themes/the-members-app.html, and for their own workouts .kim/mockups/gym/own-workouts/mock.html): today's session first, and the session, the member's history and their progress opened from it, each over the whole phone; and the member's own workouts (stage 143): started, set up for a day, kept to do again, with a weekly goal."
editUrl: false
---

The Training tab of a gym's phone app (agreed mock-ups: .kim/mockups/gym/members-app-two-themes/the-members-app.html, and for their own workouts .kim/mockups/gym/own-workouts/mock.html): today's session first, and the session, the member's history and their progress opened from it, each over the whole phone; and the member's own workouts (stage 143): started, set up for a day, kept to do again, with a weekly goal. Android's back goes one screen back: from an exercise to its session, and from the session, the history or the progress to today's. A rest under way is kept with the session and is still there when it is opened again; a timed set is stopped, as its button does. The app gives what only a phone has: `DemoVideo` plays an exercise's video in place (for example expo-video), `onRestDone` and `onHoldDone` buzz (for example expo-haptics), and `kept` is where the member's own workouts are kept on the phone (AsyncStorage, with a key for the signed-in person): with it, closing the app part-way loses nothing. `files` is its camera, its files and how it sends one (native-photos), for the picture or PDF kept with a body scan and for a coach's update that asks for a photo (stage 176).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-training.png" alt="programs-native-training, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-training` |
| Files | `training-tab.tsx`, `LICENSE` |
| Depends on | [programs-native-today](/reference/blocks/programs-native-today/), [programs-native-session](/reference/blocks/programs-native-session/), [programs-native-history](/reference/blocks/programs-native-history/), [programs-native-progress](/reference/blocks/programs-native-progress/), [programs-native-own](/reference/blocks/programs-native-own/), [programs-native-updates](/reference/blocks/programs-native-updates/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/programs/blocks/programs-native-training](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-training).
