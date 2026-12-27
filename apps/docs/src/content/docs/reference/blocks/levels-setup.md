---
title: "levels-setup"
description: "Levels being set up or changed (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #set-up-levels): the name and the levels in order on the left, what the open one takes on the right."
editUrl: false
---

Levels being set up or changed (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #set-up-levels): the name and the levels in order on the left, what the open one takes on the right. A single skill has only its own settings. Nothing is saved until Save.

<img class="cos-screen" src="/screens/levels-setup.png" alt="levels-setup, drawn with dummy data" width="1100" height="1097" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-setup` |
| Files | `editor.tsx`, `level-panel.tsx`, `setup.tsx`, `skill-row.tsx`, `type-chips.tsx`, `LICENSE` |
| Depends on | [levels-parts](/reference/blocks/levels-parts/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-levels`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.sets`](/packs/levels/tools/#sets)
- [`x.levels.save`](/packs/levels/tools/#save)
- [`x.levels.remove`](/packs/levels/tools/#remove)
- [`x.levels.putBack`](/packs/levels/tools/#putback)

Source: [packs/levels/blocks/levels-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-setup).
