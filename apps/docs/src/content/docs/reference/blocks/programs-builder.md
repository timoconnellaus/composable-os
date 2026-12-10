---
title: "programs-builder"
description: "The coach's program builder (stage 41): weeks, sessions, blocks and items, by drag and by keyboard; exercises picked from the bank; typed sets; levels; notes, for coaches or shown to members; copying a week or a session; the working copy saved as the coach goes, with the host's faults shown where they are; versions, restoring one, publishing, and assigning."
editUrl: false
---

The coach's program builder (stage 41): weeks, sessions, blocks and items, by drag and by keyboard; exercises picked from the bank; typed sets; levels; notes, for coaches or shown to members; copying a week or a session; the working copy saved as the coach goes, with the host's faults shown where they are; versions, restoring one, publishing, and assigning. Built on the web base layer. It holds no rules: what a layout may hold is the host's schema (a refused save shows the host's words at the part it names), who may publish is the host's (the button is offered from what `user.me` says, and the host decides), and assigning makes its dates in the host. Editing is `layoutEdits` from the pack's client.

<img class="cos-screen" src="/screens/programs-builder.png" alt="programs-builder, drawn with dummy data" width="1024" height="2927" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-builder` |
| Files | `program-builder.tsx`, `programs-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-input](/reference/blocks/ui-input/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-table](/reference/blocks/ui-table/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-field](/reference/blocks/ui-field/), [programs-parts](/reference/blocks/programs-parts/), [ui-alert](/reference/blocks/ui-alert/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-command](/reference/blocks/ui-command/), [ui-contents](/reference/blocks/ui-contents/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-inline-edit](/reference/blocks/ui-inline-edit/), [ui-outline](/reference/blocks/ui-outline/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-set-line](/reference/blocks/ui-set-line/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-panel](/reference/blocks/ui-side-panel/), [ui-step-track](/reference/blocks/ui-step-track/), [ui-to-check](/reference/blocks/ui-to-check/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-assistant-message](/reference/blocks/ui-assistant-message/), [ui-plan-grid](/reference/blocks/ui-plan-grid/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.get`](/reference/operations/record/#recordget)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.create`](/reference/operations/record/#recordcreate)
- [`record.versions`](/reference/operations/record/#recordversions)
- [`record.publish`](/reference/operations/record/#recordpublish)
- [`record.restoreVersion`](/reference/operations/record/#recordrestoreversion)
- [`access.mine`](/reference/operations/access/#accessmine)
- [`person.find`](/reference/operations/person/#personfind)
- [`x.programs.assign`](/packs/programs/tools/#assign)
- [`x.programs.draft`](/packs/programs/tools/#draft)
- [`x.programs.importText`](/packs/programs/tools/#importtext)

Source: [packs/programs/blocks/programs-builder](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-builder).
