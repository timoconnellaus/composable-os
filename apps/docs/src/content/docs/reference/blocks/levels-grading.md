---
title: "levels-grading"
description: "\"Grading for\": the set of levels an event grades people for, which of them, and whether anybody may book or only the invited."
editUrl: false
---

"Grading for": the set of levels an event grades people for, which of them, and whether anybody may book or only the invited.

<img class="cos-screen" src="/screens/levels-grading.png" alt="levels-grading, drawn with dummy data" width="640" height="645" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-grading` |
| Files | `for-form.tsx`, `grading-day.tsx`, `note-form.tsx`, `LICENSE` |
| Depends on | [levels-parts](/reference/blocks/levels-parts/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/pack-levels` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.grading`](/packs/levels/tools/#grading)
- [`x.levels.setGrading`](/packs/levels/tools/#setgrading)
- [`x.levels.invite`](/packs/levels/tools/#invite)
- [`x.levels.uninvite`](/packs/levels/tools/#uninvite)
- [`x.levels.grade`](/packs/levels/tools/#grade)
- [`x.levels.undoGrade`](/packs/levels/tools/#undograde)
- [`x.levels.find`](/packs/levels/tools/#find)

Source: [packs/levels/blocks/levels-grading](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-grading).
