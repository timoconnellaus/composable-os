---
title: "bookings-settings"
description: "Class settings (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `set`): how classes are booked, as sentences in the order they happen: Booking, Cancelling, Waitlist, On the day."
editUrl: false
---

Class settings (stage 153, ADR 2132; the mock-up .kim/mockups/gym/classes, `set`): how classes are booked, as sentences in the order they happen: Booking, Cancelling, Waitlist, On the day. A choice is saved as it is picked, and the panel beside them shows what a member sees with the rules as they are. What few businesses use is behind a "+". The host checks every value and works out every window and limit; nothing here decides either. A section is one entry of SECTIONS: another part of Bookings adds its own there.

<img class="cos-screen" src="/screens/bookings-settings.png" alt="bookings-settings, drawn with dummy data" width="1100" height="1893" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-settings` |
| Files | `class-settings.tsx`, `class-type-rules.tsx`, `rule-choice.tsx`, `rule-lines.tsx`, `LICENSE` |
| Depends on | [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-needs-pick](/reference/blocks/ui-needs-pick/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/) |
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

Source: [packs/bookings/blocks/bookings-settings](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-settings).
