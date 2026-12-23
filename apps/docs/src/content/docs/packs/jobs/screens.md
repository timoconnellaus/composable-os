---
title: "Jobs: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `schedule` | Schedule | [jobs-schedule](/reference/blocks/jobs-schedule/) (`Schedule`) | `jobs`, 3 | [bookVisit](/packs/jobs/tools/#bookvisit), [moveVisit](/packs/jobs/tools/#movevisit) |   |
| `customer` | Customer | [jobs-job](/reference/blocks/jobs-job/) (`JobCustomer`) |   | [jobSummary](/packs/jobs/tools/#jobsummary) | `jobs.job`, tab `overview` |
| `quote` | Quote | [jobs-job](/reference/blocks/jobs-job/) (`JobQuoteSection`) |   | [jobQuote](/packs/jobs/tools/#jobquote) | `jobs.job`, tab `overview` |
| `pipelines` | Pipelines | [jobs-job](/reference/blocks/jobs-job/) (`JobPipelines`) |   | [jobQuote](/packs/jobs/tools/#jobquote) | `jobs.job`, tab `overview` |
| `visits` | Visits | [jobs-job](/reference/blocks/jobs-job/) (`JobVisits`) |   | [jobSummary](/packs/jobs/tools/#jobsummary) | `jobs.job`, tab `overview` |
| `photos` | Photos | [jobs-job](/reference/blocks/jobs-job/) (`JobPhotos`) |   | [jobSummary](/packs/jobs/tools/#jobsummary) | `jobs.job`, tab `photos` |
| `invoices` | Invoices | [jobs-job](/reference/blocks/jobs-job/) (`JobInvoices`) |   | [jobQuote](/packs/jobs/tools/#jobquote) | `jobs.job`, tab `invoice` |
| `header` | Next step | [jobs-job](/reference/blocks/jobs-job/) (`JobHeader`) |   | [jobQuote](/packs/jobs/tools/#jobquote) | `jobs.job`, in the page's header |
| `workOrders` | Work orders | [jobs-work-orders](/reference/blocks/jobs-work-orders/) (`WorkOrders`) | `jobs`, 5 | [jobSummary](/packs/jobs/tools/#jobsummary) |   |
| `texts` | Texts | [jobs-texts](/reference/blocks/jobs-texts/) (`JobsTexts`) | `jobs`, 6 | [jobSummary](/packs/jobs/tools/#jobsummary) |   |
| `savedMessages` | Saved messages | [jobs-texts](/reference/blocks/jobs-texts/) (`JobsSavedMessages`) | `jobs`, 90 | [jobSummary](/packs/jobs/tools/#jobsummary) |   |

## Blocks

Each drawn with dummy data.

### jobs-job

Web. What to do next with a job, in its page's header beside its name (ADR 1880): send its quote, write a new one after a quote that was declined, ran out or was withdrawn, or book its first visit once there is no quote to wait for. [The block](/reference/blocks/jobs-job/).

<img class="cos-screen" src="/screens/jobs-job.png" alt="jobs-job, drawn with dummy data" width="640" height="1191" loading="lazy" decoding="async" />

### jobs-native-crew-app

Native. The crew's phone app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html): the tabs a trade's crew gets on the shared app shell (native-app). [The block](/reference/blocks/jobs-native-crew-app/).

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-crew-app.png" alt="jobs-native-crew-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### jobs-native-my-day

Native. My day in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html). [The block](/reference/blocks/jobs-native-my-day/).

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-my-day.png" alt="jobs-native-my-day, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### jobs-native-parts

Native. The parts of the crew's app: the drive to the next visit with its arrival time, the day's run, the next visit, and the app's frame and tabs. [The block](/reference/blocks/jobs-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-parts.png" alt="jobs-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### jobs-parts

Web. The parts the jobs screens share: tiles, fields, invoice lines and parties, the job report's sections and photos, and a work order's steps. [The block](/reference/blocks/jobs-parts/).

<img class="cos-screen" src="/screens/jobs-parts.png" alt="jobs-parts, drawn with dummy data" width="640" height="366" loading="lazy" decoding="async" />

### jobs-schedule

Web. The day by crew (stage 96 step 3; by crew since stage 104 step 7, ADR 1381): the day's visits in one column per crew on them (and per person on no crew), placed by the clock, with the hours down the side and a line at now. [The block](/reference/blocks/jobs-schedule/).

<img class="cos-screen" src="/screens/jobs-schedule.png" alt="jobs-schedule, drawn with dummy data" width="1280" height="923" loading="lazy" decoding="async" />

### jobs-texts

Web. The office's texts with customers and tenants (stage 98 step 5, ADR 1320): everyone the business has texts with and each person's whole history, and the page its saved messages are edited on. [The block](/reference/blocks/jobs-texts/).

<img class="cos-screen" src="/screens/jobs-texts.png" alt="jobs-texts, drawn with dummy data" width="900" height="604" loading="lazy" decoding="async" />

### jobs-work-orders

Web. The work orders list (stage 96 step 2): the open jobs by stage, from the host's answer (record.list on jobs and their stages, through the Jobs pack's hooks). [The block](/reference/blocks/jobs-work-orders/).

<img class="cos-screen" src="/screens/jobs-work-orders.png" alt="jobs-work-orders, drawn with dummy data" width="1024" height="447" loading="lazy" decoding="async" />
