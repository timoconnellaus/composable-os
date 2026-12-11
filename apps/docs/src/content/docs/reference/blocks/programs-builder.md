---
title: "programs-builder"
description: "The program builder (stage 96, step 11): the designed screens over one program's working copy."
editUrl: false
---

The program builder (stage 96, step 11): the designed screens over one program's working copy. BuilderView (gym.figcraft#152300) is the open program, its document and side panel drawn by hand in their places (builder-parts.tsx); WeeksView (#160450) the weeks side by side; HistoryView (#163233) its versions and the changes not yet published. It holds no rules: what a layout may hold is the host's schema (a refused save comes back as faults, shown where they are and in To check), who may publish is the host's (offered from `access.mine`), and assigning makes its dates in the host. Every value comes through the pack's client.

<img class="cos-screen" src="/screens/programs-builder.png" alt="programs-builder, drawn with dummy data" width="1024" height="679" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-builder` |
| Files | `program-editor.tsx`, `builder-parts.tsx`, `program-list.tsx`, `builder-view.tsx`, `weeks-view.tsx`, `history-view.tsx`, `programs-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-input](/reference/blocks/ui-input/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-field](/reference/blocks/ui-field/), [programs-parts](/reference/blocks/programs-parts/), [ui-alert](/reference/blocks/ui-alert/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-command](/reference/blocks/ui-command/), [ui-contents](/reference/blocks/ui-contents/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-inline-edit](/reference/blocks/ui-inline-edit/), [ui-outline](/reference/blocks/ui-outline/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-set-line](/reference/blocks/ui-set-line/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-panel](/reference/blocks/ui-side-panel/), [ui-to-check](/reference/blocks/ui-to-check/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-assistant-message](/reference/blocks/ui-assistant-message/), [ui-plan-grid](/reference/blocks/ui-plan-grid/), [ui-popover](/reference/blocks/ui-popover/), [ui-hooks](/reference/blocks/ui-hooks/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.get`](/reference/operations/record/#recordget)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.create`](/reference/operations/record/#recordcreate)
- [`record.versions`](/reference/operations/record/#recordversions)
- [`record.version`](/reference/operations/record/#recordversion)
- [`record.publish`](/reference/operations/record/#recordpublish)
- [`record.restoreVersion`](/reference/operations/record/#recordrestoreversion)
- [`access.mine`](/reference/operations/access/#accessmine)
- [`person.find`](/reference/operations/person/#personfind)
- [`x.programs.assign`](/packs/programs/tools/#assign)
- [`x.programs.draft`](/packs/programs/tools/#draft)
- [`x.programs.importText`](/packs/programs/tools/#importtext)

Source: [packs/programs/blocks/programs-builder](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-builder).
