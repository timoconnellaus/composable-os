---
title: "programs-builder"
description: "The program builder (stage 96 step 11, redrawn as the sheet 2026-12-12; a class program's is the class builder, class-builder.tsx, stage 93 step 21): the designed screens over one program's working copy."
editUrl: false
---

The program builder (stage 96 step 11, redrawn as the sheet 2026-12-12; a class program's is the class builder, class-builder.tsx, stage 93 step 21): the designed screens over one program's working copy. BuilderView is the open program, its session drawn by hand in its place and edited where it stands (builder-parts.tsx), for a class or for one person (where that person stands on each exercise is the host's `x.programs.standing`); NewProgram ("New program") starts one; WeeksView ("Weeks") the weeks side by side, a row filled across them; HistoryView its versions and the changes not yet published. It holds no rules: what a layout may hold is the host's schema (a refused save comes back as faults, shown on the card they are on and under "to check"), who may publish is the host's (offered from `access.mine`), and assigning makes its dates in the host. Every value comes through the pack's client.

<img class="cos-screen" src="/screens/programs-builder.png" alt="programs-builder, drawn with dummy data" width="1280" height="1340" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-builder` |
| Files | `program-editor.tsx`, `builder-parts.tsx`, `sheet-cell.tsx`, `new-program.tsx`, `program-list.tsx`, `builder-view.tsx`, `weeks-view.tsx`, `history-view.tsx`, `programs-view.tsx`, `program-page.tsx`, `class-builder.tsx`, `client-builder.tsx`, `online-builder.tsx`, `give-program.tsx`, `clients-screen.tsx`, `online-screen.tsx`, `sales-editor.tsx`, `client-program-palette.tsx`, `class-session.tsx`, `class-reorder.tsx`, `whole-program.tsx`, `phase-labels.tsx`, `palette-box.tsx`, `add-palette.tsx`, `class-plan.tsx`, `next-program-palette.tsx`, `save-to-library.tsx`, `session-reads.tsx`, `library-screen.tsx`, `use-add-box.ts`, `LICENSE` |
| Depends on | [programs-parts](/reference/blocks/programs-parts/), [programs-progress](/reference/blocks/programs-progress/), [ui-alert](/reference/blocks/ui-alert/), [ui-assistant-message](/reference/blocks/ui-assistant-message/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-avatar](/reference/blocks/ui-avatar/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-command](/reference/blocks/ui-command/), [ui-contents](/reference/blocks/ui-contents/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-inline-edit](/reference/blocks/ui-inline-edit/), [ui-input](/reference/blocks/ui-input/), [ui-kbd](/reference/blocks/ui-kbd/), [ui-outline](/reference/blocks/ui-outline/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-plan-grid](/reference/blocks/ui-plan-grid/), [ui-popover](/reference/blocks/ui-popover/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-sale-page](/reference/blocks/ui-sale-page/), [ui-search-select](/reference/blocks/ui-search-select/), [ui-select](/reference/blocks/ui-select/), [ui-set-line](/reference/blocks/ui-set-line/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-side-panel](/reference/blocks/ui-side-panel/), [ui-switch](/reference/blocks/ui-switch/), [ui-table](/reference/blocks/ui-table/), [ui-tabs](/reference/blocks/ui-tabs/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-to-check](/reference/blocks/ui-to-check/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-tooltip](/reference/blocks/ui-tooltip/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/pack-bookings`, `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.get`](/reference/operations/record/#recordget)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.create`](/reference/operations/record/#recordcreate)
- [`record.delete`](/reference/operations/record/#recorddelete)
- [`record.versions`](/reference/operations/record/#recordversions)
- [`record.version`](/reference/operations/record/#recordversion)
- [`record.publish`](/reference/operations/record/#recordpublish)
- [`record.restore`](/reference/operations/record/#recordrestore)
- [`record.restoreVersion`](/reference/operations/record/#recordrestoreversion)
- [`access.mine`](/reference/operations/access/#accessmine)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`person.find`](/reference/operations/person/#personfind)
- [`x.programs.assign`](/packs/programs/tools/#assign)
- [`x.programs.draft`](/packs/programs/tools/#draft)
- [`x.programs.standing`](/packs/programs/tools/#standing)
- [`x.programs.levelCounts`](/packs/programs/tools/#levelcounts)
- [`x.programs.phaseList`](/packs/programs/tools/#phaselist)
- [`x.programs.exercisesUpsert`](/packs/programs/tools/#exercisesupsert)
- [`x.programs.phaseDelete`](/packs/programs/tools/#phasedelete)
- [`x.programs.progressionWrite`](/packs/programs/tools/#progressionwrite)
- [`x.programs.libraryFind`](/packs/programs/tools/#libraryfind)
- [`x.programs.classRefresh`](/packs/programs/tools/#classrefresh)
- [`x.programs.classQueue`](/packs/programs/tools/#classqueue)
- [`x.programs.classNext`](/packs/programs/tools/#classnext)
- [`x.programs.classUnqueue`](/packs/programs/tools/#classunqueue)
- [`x.programs.librarySave`](/packs/programs/tools/#librarysave)
- [`x.programs.clients`](/packs/programs/tools/#clients)
- [`x.programs.clientDid`](/packs/programs/tools/#clientdid)
- [`x.programs.clientProgram`](/packs/programs/tools/#clientprogram)
- [`x.programs.clientRefresh`](/packs/programs/tools/#clientrefresh)
- [`x.programs.clientUndo`](/packs/programs/tools/#clientundo)
- [`person.create`](/reference/operations/person/#personcreate)
- [`x.programs.onlineList`](/packs/programs/tools/#onlinelist)
- [`x.programs.onlineStartWaiting`](/packs/programs/tools/#onlinestartwaiting)
- [`x.programs.keyDateSet`](/packs/programs/tools/#keydateset)
- [`record.unpublish`](/reference/operations/record/#recordunpublish)
- [`media.list`](/reference/operations/media/#medialist)
- [`x.programs.clientScanAdd`](/packs/programs/tools/#clientscanadd)
- [`x.programs.clientScanRemove`](/packs/programs/tools/#clientscanremove)
- [`x.programs.clientTargetSave`](/packs/programs/tools/#clienttargetsave)
- [`x.programs.clientTargetRemove`](/packs/programs/tools/#clienttargetremove)

Source: [packs/programs/blocks/programs-builder](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-builder).
