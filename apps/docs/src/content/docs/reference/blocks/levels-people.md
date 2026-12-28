---
title: "levels-people"
description: "Everyone at each level of a set, or who has a single skill, with no class needed (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up)."
editUrl: false
---

Everyone at each level of a set, or who has a single skill, with no class needed (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up). Someone new to the set is found by name and opened, and staff give them their first level there. A day's-work screen.

<img class="cos-screen" src="/screens/levels-people.png" alt="levels-people, drawn with dummy data" width="1024" height="741" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-people` |
| Files | `levels-people.tsx`, `LICENSE` |
| Depends on | [levels-parts](/reference/blocks/levels-parts/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-side-dock](/reference/blocks/ui-side-dock/) |
| Packages | `@composable-os/client`, `@composable-os/pack-levels`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.sets`](/packs/levels/tools/#sets)
- [`x.levels.people`](/packs/levels/tools/#people)
- [`x.levels.find`](/packs/levels/tools/#find)
- [`x.levels.person`](/packs/levels/tools/#person)
- [`x.levels.tickSkill`](/packs/levels/tools/#tickskill)
- [`x.levels.untick`](/packs/levels/tools/#untick)
- [`x.levels.move`](/packs/levels/tools/#move)
- [`x.levels.undoMove`](/packs/levels/tools/#undomove)
- [`x.levels.grade`](/packs/levels/tools/#grade)
- [`x.levels.undoGrade`](/packs/levels/tools/#undograde)
- [`x.levels.nextGradings`](/packs/levels/tools/#nextgradings)
- [`x.levels.invite`](/packs/levels/tools/#invite)
- [`x.levels.uninvite`](/packs/levels/tools/#uninvite)
- [`record.certificate`](/reference/operations/record/#recordcertificate)

Source: [packs/levels/blocks/levels-people](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-people).
