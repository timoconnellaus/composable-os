---
title: "jobs-properties"
description: "The Properties list (design/apps/trade.figcraft#42933): the sites the business works at, under the agency that orders work there, each with its work orders counted."
editUrl: false
---

The Properties list (design/apps/trade.figcraft#42933): the sites the business works at, under the agency that orders work there, each with its work orders counted. All of it is the host's answer to record.list (sites, jobs, work orders, organisations) arranged by the Jobs client; the search and the two filters only narrow what was answered. It reads: adding a property waits on the fields the sheet asks for (landlord, tenant, getting in), which a site does not have yet, and the tenant, the landlord and repeat faults on a row wait on the same.

<img class="cos-screen" src="/screens/jobs-properties.png" alt="jobs-properties, drawn with dummy data" width="1024" height="577" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-properties` |
| Files | `properties.tsx`, `view.tsx`, `empty-view.tsx` |
| Depends on | [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle](/reference/blocks/ui-toggle/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)

Source: [packs/jobs/blocks/jobs-properties](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-properties).
