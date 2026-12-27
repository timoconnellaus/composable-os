---
title: "community-settings"
description: "Community's settings (stage 149), over core's extensionSettings: a switch or a choice is saved as it is picked, words in a box with Save."
editUrl: false
---

Community's settings (stage 149), over core's extensionSettings: a switch or a choice is saved as it is picked, words in a box with Save. The host checks each and refuses what it will not take; the refusal shows here. Switching posts on asks once, with what to have checked first.

<img class="cos-screen" src="/screens/community-settings.png" alt="community-settings, drawn with dummy data" width="768" height="1083" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-settings` |
| Files | `settings-screen.tsx`, `settings-view.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`extensionSettings.update`](/reference/operations/extensionsettings/#extensionsettingsupdate)
- [`x.community.starterWords`](/packs/community/tools/#starterwords)
- [`photo.settings.get`](/reference/operations/photo/#photosettingsget)
- [`photo.settings.set`](/reference/operations/photo/#photosettingsset)

Source: [packs/community/blocks/community-settings](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-settings).
