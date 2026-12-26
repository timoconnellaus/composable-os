---
title: "programs-progress"
description: "History and progress (stage 41): per exercise, a person's sets over time and their bests; per program, sessions done against planned."
editUrl: false
---

History and progress (stage 41): per exercise, a person's sets over time and their bests; per program, sessions done against planned. For a member (themselves) or a coach (`personId`). Built on the web base layer. The sets and the bests are worked out by the host (`useProgress`, `useHistory`); this lays them out. Under them, their goals, tests and body scans (stage 172), for an app whose hooks have them.

<img class="cos-screen" src="/screens/programs-progress.png" alt="programs-progress, drawn with dummy data" width="820" height="2759" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-progress` |
| Files | `progress.tsx`, `results.tsx`, `goals-card.tsx`, `scans-card.tsx`, `result-dialog.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-table](/reference/blocks/ui-table/), [ui-field](/reference/blocks/ui-field/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-input](/reference/blocks/ui-input/), [ui-line-chart](/reference/blocks/ui-line-chart/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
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
- [`photo.checkUpload`](/reference/operations/photo/#photocheckupload)
- [`photo.open`](/reference/operations/photo/#photoopen)

Source: [packs/programs/blocks/programs-progress](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-progress).
