---
title: "bookings-bring-setup"
description: "House rules and gear, set up by staff: the rules and where each shows, the things people need, and what each class, one to one and room asks for."
editUrl: false
---

House rules and gear, set up by staff: the rules and where each shows, the things people need, and what each class, one to one and room asks for. A rule's place is changed in its row and saved at once; the rest opens in a sheet. Follows the owner's drawings: the list of rules with a place each (.kim/mockups/gym/running/, "warning-1") and "Needed for a class" (.kim/mockups/gym/community/, "gear"). What each class asks for has no drawing.

<img class="cos-screen" src="/screens/bookings-bring-setup.png" alt="bookings-bring-setup, drawn with dummy data" width="1280" height="1352" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-bring-setup` |
| Files | `setup.tsx`, `rule-sheet.tsx`, `gear-sheet.tsx`, `place-sheet.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-picker](/reference/blocks/ui-picker/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.bringSetup`](/packs/bookings/tools/#bringsetup)
- [`x.bookings.houseRulesSave`](/packs/bookings/tools/#houserulessave)
- [`x.bookings.gearSave`](/packs/bookings/tools/#gearsave)
- [`x.bookings.bringSave`](/packs/bookings/tools/#bringsave)
- [`x.bookings.bringRemove`](/packs/bookings/tools/#bringremove)
- [`settings.get`](/reference/operations/settings/#settingsget)

Source: [packs/bookings/blocks/bookings-bring-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-bring-setup).
