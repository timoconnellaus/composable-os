---
title: "jobs-job"
description: "A job's quote, on the job's own page (stage 104 step 18): its lines with what each comes to, the total and its dates; sending it; and booking the first visit once its customer has accepted."
editUrl: false
---

A job's quote, on the job's own page (stage 104 step 18): its lines with what each comes to, the total and its dates; sending it; and booking the first visit once its customer has accepted. Jobs writes no quote. What a quote for the job says is the host's answer (`x.jobs.quoteFor`), and the person signed in makes the draft and sends it with core's own operations, as themselves. A deposit over the state's limit is said before the quote goes, and is theirs to decide.

<img class="cos-screen" src="/screens/jobs-job.png" alt="jobs-job, drawn with dummy data" width="640" height="973" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-job` |
| Files | `quote.tsx`, `pipelines.tsx`, `customer.tsx`, `photos.tsx`, `LICENSE` |
| Depends on | [pipelines-offers](/reference/blocks/pipelines-offers/), [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-photo](/reference/blocks/ui-photo/), [ui-record](/reference/blocks/ui-record/) |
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
- [`x.pipelines.cardsAbout`](/packs/pipelines/tools/#cardsabout)
- [`user.list`](/reference/operations/user/#userlist)
- [`contact.offers`](/reference/operations/contact/#contactoffers)
- [`person.contact.record`](/reference/operations/person/#personcontactrecord)

Source: [packs/jobs/blocks/jobs-job](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-job).
