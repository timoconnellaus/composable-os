---
title: "levels-class"
description: "A class's people by level (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up), beside the class's own list: who is at which level, what each has towards the next and who is ready."
editUrl: false
---

A class's people by level (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up), beside the class's own list: who is at which level, what each has towards the next and who is ready. A person opens beside it, or over it on a phone. A day's-work screen.

<img class="cos-screen" src="/screens/levels-class.png" alt="levels-class, drawn with dummy data" width="1100" height="808" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-class` |
| Files | `class-levels.tsx`, `LICENSE` |
| Depends on | [levels-parts](/reference/blocks/levels-parts/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-side-dock](/reference/blocks/ui-side-dock/) |
| Packages | `@composable-os/client`, `@composable-os/pack-levels` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.classLevels`](/packs/levels/tools/#classlevels)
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

Source: [packs/levels/blocks/levels-class](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-class).
