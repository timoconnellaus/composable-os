---
title: "jobs-work-orders"
description: "The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer (record.list on jobs and their stages, through the Jobs pack's hooks)."
editUrl: false
---

The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer (record.list on jobs and their stages, through the Jobs pack's hooks). A row says the ordering business's spending limit and its own number when the job has a work order (jobs.order, stage 104 step 3), how the job is priced, and "Urgent" in red on an urgent one, which is first in its group (step 2). Taking a new work order waits on the sheet's choices (agency, property) being wired; until then the screen reads.

<img class="cos-screen" src="/screens/jobs-work-orders.png" alt="jobs-work-orders, drawn with dummy data" width="1024" height="447" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-work-orders` |
| Files | `work-orders.tsx`, `view.tsx`, `customer-jobs.tsx`, `customer-jobs-view.tsx`, `LICENSE` |
| Depends on | [jobs-parts](/reference/blocks/jobs-parts/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-messages](/reference/blocks/ui-messages/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-party-card](/reference/blocks/ui-party-card/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-spending-limit](/reference/blocks/ui-spending-limit/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-timeline](/reference/blocks/ui-timeline/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)
- [`settings.get`](/reference/operations/settings/#settingsget)

Source: [packs/jobs/blocks/jobs-work-orders](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-work-orders).
