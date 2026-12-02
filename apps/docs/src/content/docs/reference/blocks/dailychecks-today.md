---
title: "dailychecks-today"
description: "Today's checklists (ADR 0651; rebuilt in stage 86 step 2 as a day's-work screen): the checklists done on their own (opening, closing, cleaning) that are due today and that the viewer may do."
editUrl: false
---

Today's checklists (ADR 0651; rebuilt in stage 86 step 2 as a day's-work screen): the checklists done on their own (opening, closing, cleaning) that are due today and that the viewer may do. Each says how far it has got and when it is due, then its steps as rows with a tick: one tap ticks a step done, the same tap again clears it. "Not done" is the rare way, a small button at the row's end that opens the one note box, under that row only, asking why. A step that needs a note to be ticked done opens the same box when ticked. Whoever ticks a step ticks it as themselves (the owner, 2026-12-02); whoever ticks the last step finishes it, and a finished one never changes. The host decides everything here: what is due, who may do it (`canTick`), whether a step needs a note, when it is finished. This shows its answer and its refusals. What someone writes on a step and why it was not done are private: kept only in this screen's state, sent with `forgetAfter` (never in a URL, storage or a query's key), cleared when the page is left, and read again when the browser brings it back. Words from the pack's message file (U32), the product's glossary given by the admin.

<img class="cos-screen" src="/screens/dailychecks-today.png" alt="dailychecks-today, drawn with dummy data" width="720" height="1027" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [dailychecks](/packs/dailychecks/screens/) |
| Add it | `cos add dailychecks-today` |
| Files | `today.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-input](/reference/blocks/ui-input/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-field](/reference/blocks/ui-field/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-tick](/reference/blocks/ui-tick/), [ui-work-row](/reference/blocks/ui-work-row/) |
| Packages | `@composable-os/client`, `@composable-os/pack-dailychecks` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.dailychecks.today`](/packs/dailychecks/tools/#today)
- [`x.dailychecks.tick`](/packs/dailychecks/tools/#tick)
- [`x.dailychecks.done`](/packs/dailychecks/tools/#done)

Source: [packs/dailychecks/blocks/dailychecks-today](https://github.com/timoconnellaus/composable-os/tree/main/packs/dailychecks/blocks/dailychecks-today).
