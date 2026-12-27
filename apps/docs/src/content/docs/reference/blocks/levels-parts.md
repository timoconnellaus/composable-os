---
title: "levels-parts"
description: "People by level: a heading for each level, and a row for each person with what they have towards the next."
editUrl: false
---

People by level: a heading for each level, and a row for each person with what they have towards the next. A row opens the person.

<img class="cos-screen" src="/screens/levels-parts.png" alt="levels-parts, drawn with dummy data" width="480" height="741" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-parts` |
| Files | `groups.tsx`, `parts.tsx`, `person-view.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-field](/reference/blocks/ui-field/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/pack-levels`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.person`](/packs/levels/tools/#person)
- [`x.levels.tickSkill`](/packs/levels/tools/#tickskill)
- [`x.levels.untick`](/packs/levels/tools/#untick)
- [`x.levels.move`](/packs/levels/tools/#move)
- [`x.levels.undoMove`](/packs/levels/tools/#undomove)

Source: [packs/levels/blocks/levels-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-parts).
