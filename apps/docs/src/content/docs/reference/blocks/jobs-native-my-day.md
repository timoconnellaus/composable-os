---
title: "jobs-native-my-day"
description: "My day in the crew's app (stage 96 step 4, drawn by MyDayView): the crew's visits today from myVisits, the one they are on or going to next first."
editUrl: false
---

My day in the crew's app (stage 96 step 4, drawn by MyDayView): the crew's visits today from myVisits, the one they are on or going to next first. A booked visit is driven to (Start driving: markOnTheWay); once on the way, Start visit says they are there (markOnSite). Partly wired (stage 96 Status): the run (its stops, drives and the time back at the depot) waits on runs; the text on the way waits on texting from the crew's phone; the client's name and phone (the owner, 2026-12-10: the crew's own visits only) fill the visit's Tenant row when the job has a tenant: the design's row names a tenant, so a customer's waits for a row that names its role, and the phone is words until the row can be pressed to call or text; the work order waits with the trade fields; the crew sees no prices, so no spending limit. On site, Finish visit says the work is done (markDone). The day done's driving and on-site totals wait on runs.

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-my-day.png" alt="jobs-native-my-day, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-native-my-day` |
| Files | `my-day.tsx`, `LICENSE` |
| Depends on | [jobs-native-parts](/reference/blocks/jobs-native-parts/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.jobs.myVisits`](/packs/jobs/tools/#myvisits)
- [`x.jobs.markOnTheWay`](/packs/jobs/tools/#markontheway)
- [`x.jobs.markOnSite`](/packs/jobs/tools/#markonsite)

Source: [packs/jobs/blocks/jobs-native-my-day](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-native-my-day).
