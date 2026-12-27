---
title: "bookings-settings"
description: "\"Different at a location\" under a rule's sentence (stage 168, ADR 2280): the same choices, for one location."
editUrl: false
---

"Different at a location" under a rule's sentence (stage 168, ADR 2280): the same choices, for one location. Saved as they are picked, like the rules themselves. The host keeps the values and reads them wherever the rule is asked; with one location nothing is drawn or read.

<img class="cos-screen" src="/screens/bookings-settings.png" alt="bookings-settings, drawn with dummy data" width="1100" height="2187" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-settings` |
| Files | `at-locations.tsx`, `class-settings.tsx`, `class-type-rules.tsx`, `rule-choice.tsx`, `rule-lines.tsx`, `LICENSE` |
| Depends on | [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-different-at](/reference/blocks/ui-different-at/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-needs-pick](/reference/blocks/ui-needs-pick/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/) |
| Packages | `@composable-os/pack-bookings` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`extensionSettings.update`](/reference/operations/extensionsettings/#extensionsettingsupdate)
- [`needs.choices`](/reference/operations/needs/#needschoices)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.get`](/reference/operations/record/#recordget)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`settings.get`](/reference/operations/settings/#settingsget)
- [`location.list`](/reference/operations/location/#locationlist)
- [`location.values.list`](/reference/operations/location/#locationvalueslist)
- [`location.values.set`](/reference/operations/location/#locationvaluesset)

Source: [packs/bookings/blocks/bookings-settings](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-settings).
