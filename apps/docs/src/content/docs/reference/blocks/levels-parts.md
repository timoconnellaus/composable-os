---
title: "levels-parts"
description: "A certificate as it is on paper, and the way to save it (drawn in .kim/mockups/gym/coaching/mock.html, #a-childs-level)."
editUrl: false
---

A certificate as it is on paper, and the way to save it (drawn in .kim/mockups/gym/coaching/mock.html, #a-childs-level). Read from the record each time, so the name is the one they have today, and it opens for whoever may see the level (ADR 2351). It is white in the dark too: it is the page that will be printed.

<img class="cos-screen" src="/screens/levels-parts.png" alt="levels-parts, drawn with dummy data" width="480" height="1022" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-parts` |
| Files | `certificate.tsx`, `find-person.tsx`, `groups.tsx`, `parts.tsx`, `person-view.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/pack-levels`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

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
- [`x.levels.find`](/packs/levels/tools/#find)

Source: [packs/levels/blocks/levels-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-parts).
