---
title: "jobs-work-orders"
description: "The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer (record.list on jobs and their stages, through the Jobs pack's hooks)."
editUrl: false
---

The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer (record.list on jobs and their stages, through the Jobs pack's hooks). What the trades product adds to a work order (the agency's number, its spending limit) is not in this repository: those facts are drawn when the host gives them (Questions, 2). Taking a new work order waits on the sheet's choices (agency, property) being wired; until then the screen reads.

<img class="cos-screen" src="/screens/jobs-work-orders.png" alt="jobs-work-orders, drawn with dummy data" width="1024" height="432" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-work-orders` |
| Files | `work-orders.tsx`, `view.tsx`, `customer-jobs-view.tsx`, `LICENSE` |
| Depends on | [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-messages](/reference/blocks/ui-messages/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-party-card](/reference/blocks/ui-party-card/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-spending-limit](/reference/blocks/ui-spending-limit/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-timeline](/reference/blocks/ui-timeline/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)

Source: [packs/jobs/blocks/jobs-work-orders](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-work-orders).
