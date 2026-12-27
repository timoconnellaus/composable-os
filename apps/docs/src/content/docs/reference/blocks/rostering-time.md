---
title: "rostering-time"
description: "Timesheets (stage 96 step 4): the time waiting for approval, a row a person, sorted into longer than rostered, shorter than rostered and as rostered."
editUrl: false
---

Timesheets (stage 96 step 4): the time waiting for approval, a row a person, sorted into longer than rostered, shorter than rostered and as rostered. The view (time-view.tsx) draws it; this file holds its data, the host's own read (x.rostering.timeWaiting): each entry beside its shift and the tolerance either way.

<img class="cos-screen" src="/screens/rostering-time.png" alt="rostering-time, drawn with dummy data" width="1440" height="611" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [rostering](/packs/rostering/screens/) |
| Add it | `cos add rostering-time` |
| Files | `time.tsx`, `time-view.tsx`, `LICENSE` |
| Depends on | [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-today](/reference/blocks/ui-today/) |
| Packages | `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.timeWaiting`](/packs/rostering/tools/#timewaiting)

Source: [packs/rostering/blocks/rostering-time](https://github.com/timoconnellaus/composable-os/tree/main/packs/rostering/blocks/rostering-time).
