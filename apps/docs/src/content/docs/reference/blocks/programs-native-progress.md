---
title: "programs-native-progress"
description: "A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of those planned, this week's, and per exercise the best the host worked out; pressing an exercise shows its trend and each day's heaviest set."
editUrl: false
---

A person's progress, for the mobile app (stage 41; its look stage 96 step 10): sessions done of those planned, this week's, and per exercise the best the host worked out; pressing an exercise shows its trend and each day's heaviest set. The views draw it; this file holds their data: the host's reads (x.programs.progress, x.programs.history, the person's sessions this week), nothing worked out here that the host decides. Stage 172 puts tests, body scans and goals beside the lifts, with a switch between them (drawing: .kim/mockups/gym/tests-scans-goals, "See your progress"). Tests and Scans are there only where the gym uses them; an app built before them shows the lifts alone.

<img class="cos-screen cos-screen-native" src="/screens/programs-native-progress.png" alt="programs-native-progress, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-progress` |
| Files | `progress-screen.tsx`, `progress-frame.tsx`, `progress-view.tsx`, `exercise-progress-view.tsx`, `tests-tab.tsx`, `scans-tab.tsx`, `goals-tab.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-photos](/reference/blocks/native-photos/), [programs-native-own](/reference/blocks/programs-native-own/), [programs-native-parts](/reference/blocks/programs-native-parts/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.progress`](/packs/programs/tools/#progress)
- [`x.programs.history`](/packs/programs/tools/#history)
- [`x.programs.tests`](/packs/programs/tools/#tests)
- [`x.programs.resultSave`](/packs/programs/tools/#resultsave)
- [`x.programs.resultRemove`](/packs/programs/tools/#resultremove)
- [`x.programs.scans`](/packs/programs/tools/#scans)
- [`x.programs.scanAdd`](/packs/programs/tools/#scanadd)
- [`x.programs.scanRemove`](/packs/programs/tools/#scanremove)
- [`x.programs.clientScanAdd`](/packs/programs/tools/#clientscanadd)
- [`x.programs.clientScanRemove`](/packs/programs/tools/#clientscanremove)
- [`x.programs.targets`](/packs/programs/tools/#targets)
- [`x.programs.targetSave`](/packs/programs/tools/#targetsave)
- [`x.programs.targetRemove`](/packs/programs/tools/#targetremove)
- [`x.programs.clientTargetSave`](/packs/programs/tools/#clienttargetsave)
- [`x.programs.clientTargetRemove`](/packs/programs/tools/#clienttargetremove)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)

Source: [packs/programs/blocks/programs-native-progress](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-progress).
