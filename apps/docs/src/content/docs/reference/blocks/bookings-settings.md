---
title: "bookings-settings"
description: "What cancelling late and not turning up cost, as sentences (stage 164, ADRs 2240 to 2242; the mock-up .kim/mockups/gym/classes, `set`, `set-fee` and `set-stop`)."
editUrl: false
---

What cancelling late and not turning up cost, as sentences (stage 164, ADRs 2240 to 2242; the mock-up .kim/mockups/gym/classes, `set`, `set-fee` and `set-stop`). Fees and stops start off and are behind a "+". The host works out every cost, count and stop; nothing here decides one.

<img class="cos-screen" src="/screens/bookings-settings.png" alt="bookings-settings, drawn with dummy data" width="1100" height="3411" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-settings` |
| Files | `cancel-rules.tsx`, `at-locations.tsx`, `class-settings.tsx`, `class-type-rules.tsx`, `on-the-day.tsx`, `make-up-rules.tsx`, `free-class-rules.tsx`, `rule-choice.tsx`, `rule-lines.tsx`, `LICENSE` |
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
