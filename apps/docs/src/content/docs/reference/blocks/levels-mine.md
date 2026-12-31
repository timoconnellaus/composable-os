---
title: "levels-mine"
description: "A person's levels in My account (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is left for the next, and a parent's children under their names."
editUrl: false
---

A person's levels in My account (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is left for the next, and a parent's children under their names. A single skill is one line. Staff tick and move. Above it, a grading they or a child are invited to (stage 175): book it on the event's own page, or say not this time. Under a level, its certificate, how the last grading went, and the classes it opens. Who sees a child's is the host's answer.

<img class="cos-screen" src="/screens/levels-mine.png" alt="levels-mine, drawn with dummy data" width="640" height="1490" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-mine` |
| Files | `my-levels.tsx`, `LICENSE` |
| Depends on | [levels-parts](/reference/blocks/levels-parts/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-levels`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.mine`](/packs/levels/tools/#mine)
- [`x.levels.myGradings`](/packs/levels/tools/#mygradings)
- [`x.levels.answerInvitation`](/packs/levels/tools/#answerinvitation)
- [`x.levels.nextClasses`](/packs/levels/tools/#nextclasses)
- [`record.certificate`](/reference/operations/record/#recordcertificate)

Source: [packs/levels/blocks/levels-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-mine).
