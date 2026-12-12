---
title: "programs-bank"
description: "The exercise bank (stage 41; its view stage 96, BankView from the design): browse, search and filter the gym's exercises, open one to read it, add one, and edit one with its easier and harder versions."
editUrl: false
---

The exercise bank (stage 41; its view stage 96, BankView from the design): browse, search and filter the gym's exercises, open one to read it, add one, and edit one with its easier and harder versions. Built on the web base layer. What an exercise may hold is the host's (a refused save shows its words); how many programs use each is the host's (`x.programs.bankUsage`). Adding and editing are offered as the host says this person may (`access.mine`, ADR 1001): a coach adds, and edits nothing. The add and edit form has no design yet and stays below the view, as do the filter by training type and the exercises with no type (stage 93 step 1, ADR 1270), each with the type its old theme suggests for a coach to confirm: nothing is set silently.

<img class="cos-screen" src="/screens/programs-bank.png" alt="programs-bank, drawn with dummy data" width="1280" height="1709" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-bank` |
| Files | `exercise-bank.tsx`, `bank-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-input](/reference/blocks/ui-input/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-field](/reference/blocks/ui-field/), [ui-picker](/reference/blocks/ui-picker/), [programs-parts](/reference/blocks/programs-parts/), [ui-outline](/reference/blocks/ui-outline/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-panel](/reference/blocks/ui-side-panel/), [ui-step-track](/reference/blocks/ui-step-track/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)
- [`record.create`](/reference/operations/record/#recordcreate)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`access.mine`](/reference/operations/access/#accessmine)
- [`x.programs.bankUsage`](/packs/programs/tools/#bankusage)

Source: [packs/programs/blocks/programs-bank](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-bank).
