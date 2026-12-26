---
title: "programs-native-own"
description: "A member's own workouts, from the draft on the phone to the views (stage 143)."
editUrl: false
---

A member's own workouts, from the draft on the phone to the views (stage 143). The workout under way and what waits to be sent are the pack's (`useOwnWorkouts`): every press is kept on the phone at once, so leaving or closing the app loses nothing. The views draw it; this file holds which of them is open and what a press does. It holds no rules: whether a member may make one, what a set may hold and who reads it are the host's.

<img class="cos-screen cos-screen-native" src="/screens/programs-native-own.png" alt="programs-native-own, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-own` |
| Files | `own-flow.tsx`, `own-parts.tsx`, `workout-view.tsx`, `picker-view.tsx`, `finished-view.tsx`, `saved-view.tsx`, `start-sheet.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.ownTraining`](/packs/programs/tools/#owntraining)
- [`x.programs.ownBank`](/packs/programs/tools/#ownbank)
- [`x.programs.ownSave`](/packs/programs/tools/#ownsave)
- [`x.programs.ownDelete`](/packs/programs/tools/#owndelete)
- [`x.programs.workoutSave`](/packs/programs/tools/#workoutsave)
- [`x.programs.workoutDelete`](/packs/programs/tools/#workoutdelete)
- [`x.programs.goalSet`](/packs/programs/tools/#goalset)

Source: [packs/programs/blocks/programs-native-own](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-own).
