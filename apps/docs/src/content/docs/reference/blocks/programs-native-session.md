---
title: "programs-native-session"
description: "One session to do, for the mobile app (stage 41; its look stage 96 step 10): the session's blocks and exercises; an exercise's sets, ticked one tap each with the numbers shown (the suggestion), a done set changed on its own screen; the rest after a set; a timed set's clock; finishing, which says what was not ticked; and the session done."
editUrl: false
---

One session to do, for the mobile app (stage 41; its look stage 96 step 10): the session's blocks and exercises; an exercise's sets, ticked one tap each with the numbers shown (the suggestion), a done set changed on its own screen; the rest after a set; a timed set's clock; finishing, which says what was not ticked; and the session done. A member's own session, a class's (the level they take), or a coach logging for a client (`personId`). The views are written by hand from the shared phone parts, to match what the owner agreed (ADR 1770); this file holds their data and what each press does. Every change shows at once and goes to the host through the pack's one queue (`useSessionLog`): in order, retried when it fails, flushed when the app goes to the background and when the screen is left, and it says when something could not be saved. The app gives the buzz at the end of a rest (`onRestDone`, for example `expo-haptics`), so this block needs no device package. The rest and a timed set are kept as times of the day with the session's log (`Running`): they are right after the phone was locked or the app was in the background, and they are still there when the session is left and opened again. It holds no rules: targets, whose session it is and what may be logged are the host's, and a set it refuses is shown with its reason. A session whose last part is done for time, or for as many rounds as possible, has one result for the whole workout (stage 172): a row at the foot and on the session done, with theirs last time, and its form. An app built before it goes on without.

<img class="cos-screen cos-screen-native" src="/screens/programs-native-session.png" alt="programs-native-session, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-session` |
| Files | `session-screen.tsx`, `done-view.tsx`, `exercise-view.tsx`, `finish-view.tsx`, `hold-view.tsx`, `session-view.tsx`, `set-view.tsx`, `whole-row.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [programs-native-parts](/reference/blocks/programs-native-parts/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.sessionGet`](/packs/programs/tools/#sessionget)
- [`x.programs.logAdd`](/packs/programs/tools/#logadd)
- [`x.programs.logRemove`](/packs/programs/tools/#logremove)
- [`x.programs.sessionComplete`](/packs/programs/tools/#sessioncomplete)
- [`x.programs.workoutResult`](/packs/programs/tools/#workoutresult)
- [`x.programs.resultSave`](/packs/programs/tools/#resultsave)

Source: [packs/programs/blocks/programs-native-session](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-session).
