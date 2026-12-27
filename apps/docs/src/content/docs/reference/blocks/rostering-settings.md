---
title: "rostering-settings"
description: "Team settings (Tradies' Team slice): how the roster, timesheets and pay periods work, as sentences whose choices are Rostering's settings, then the duties."
editUrl: false
---

Team settings (Tradies' Team slice): how the roster, timesheets and pay periods work, as sentences whose choices are Rostering's settings, then the duties. The view (settings-view.tsx) draws it; this file holds its data: core's extensionSettings for Rostering (each choice saved as it is picked, checked by the host), the duties and their running series, and the checklists' steps. Nothing here decides what a setting does or whether a value is allowed: the host refuses what it will not take, and the refusal is shown.

<img class="cos-screen" src="/screens/rostering-settings.png" alt="rostering-settings, drawn with dummy data" width="1024" height="1041" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [rostering](/packs/rostering/screens/) |
| Add it | `cos add rostering-settings` |
| Files | `settings.tsx`, `settings-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/) |
| Packages | `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`extensionSettings.update`](/reference/operations/extensionsettings/#extensionsettingsupdate)
- [`record.list`](/reference/operations/record/#recordlist)
- [`checklist.list`](/reference/operations/checklist/#checklistlist)

Source: [packs/rostering/blocks/rostering-settings](https://github.com/timoconnellaus/composable-os/tree/main/packs/rostering/blocks/rostering-settings).
