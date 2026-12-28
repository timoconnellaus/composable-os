---
title: "jobs-job"
description: "What to do next with a job, in its page's header beside its name (ADR 1880): send its quote, write a new one after a quote that was declined, ran out or was withdrawn, or book its first visit once there is no quote to wait for."
editUrl: false
---

What to do next with a job, in its page's header beside its name (ADR 1880): send its quote, write a new one after a quote that was declined, ran out or was withdrawn, or book its first visit once there is no quote to wait for. Nothing when none is next. The person signed in makes the draft and sends it with core's own operations, as themselves. A deposit over the state's limit, or prices that have changed since the draft was written, is said here before the quote goes, whichever tab is open, and is theirs to decide. When the connection drops, the same call is made again with the same key, which the host answers without doing it twice; what is still not known is said, and the next press finds out first.

<img class="cos-screen" src="/screens/jobs-job.png" alt="jobs-job, drawn with dummy data" width="640" height="1205" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-job` |
| Files | `header.tsx`, `quote.tsx`, `pipelines.tsx`, `customer.tsx`, `visits.tsx`, `photos.tsx`, `invoices.tsx`, `LICENSE` |
| Depends on | [pipelines-offers](/reference/blocks/pipelines-offers/), [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-record](/reference/blocks/ui-record/), [ui-table](/reference/blocks/ui-table/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs`, `@composable-os/pack-pipelines` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.jobs.jobQuote`](/packs/jobs/tools/#jobquote)
- [`x.jobs.quoteFor`](/packs/jobs/tools/#quotefor)
- [`x.jobs.jobSummary`](/packs/jobs/tools/#jobsummary)
- [`x.jobs.jobPhotos`](/packs/jobs/tools/#jobphotos)
- [`quote.create`](/reference/operations/quote/#quotecreate)
- [`quote.send`](/reference/operations/quote/#quotesend)
- [`settings.get`](/reference/operations/settings/#settingsget)
- [`record.list`](/reference/operations/record/#recordlist)
- [`record.contacts`](/reference/operations/record/#recordcontacts)
- [`x.pipelines.cardsAbout`](/packs/pipelines/tools/#cardsabout)
- [`user.list`](/reference/operations/user/#userlist)
- [`contact.offers`](/reference/operations/contact/#contactoffers)
- [`person.contact.record`](/reference/operations/person/#personcontactrecord)

Source: [packs/jobs/blocks/jobs-job](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-job).
