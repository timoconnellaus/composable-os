---
title: "programs-native-progress"
description: "A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of those planned, this week's, and per exercise the best the host worked out; pressing an exercise shows its trend and each day's heaviest set."
editUrl: false
---

A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of those planned, this week's, and per exercise the best the host worked out; pressing an exercise shows its trend and each day's heaviest set. The views are generated from the design (design/apps/gym.figcraft#106465, #106466); this file holds their data: the host's reads (x.programs.progress, x.programs.history, the person's sessions this week), nothing worked out here that the host decides.

<img class="cos-screen cos-screen-native" src="/screens/programs-native-progress.png" alt="programs-native-progress, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-progress` |
| Files | `progress-screen.tsx`, `exercise-progress-view.tsx`, `progress-view.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.progress`](/packs/programs/tools/#progress)
- [`x.programs.history`](/packs/programs/tools/#history)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)

Source: [packs/programs/blocks/programs-native-progress](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-progress).
