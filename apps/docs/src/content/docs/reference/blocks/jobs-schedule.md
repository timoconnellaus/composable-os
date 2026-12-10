---
title: "jobs-schedule"
description: "Day by van (stage 96 step 3): the day's visits in one column per crew, placed by the clock, with the hours down the side and a line at now; on a phone, one crew's day at a time, chosen above."
editUrl: false
---

Day by van (stage 96 step 3): the day's visits in one column per crew, placed by the clock, with the hours down the side and a line at now; on a phone, one crew's day at a time, chosen above. The page is generated from the design (day-view.tsx); the day itself is drawn here, by hand from the design's draft, as it places visits by time. Who goes where is the roster's: each visit is its crew's places on it (shifts of jobs.assignment, ADR 0621), read through Rostering's week for the day. The runs between visits (drives, breaks, the order to go in) are planned by a later stage (Plan the day waits), so none is drawn.

<img class="cos-screen" src="/screens/jobs-schedule.png" alt="jobs-schedule, drawn with dummy data" width="1280" height="923" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-schedule` |
| Files | `day.tsx`, `day-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-schedule](/reference/blocks/ui-schedule/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs`, `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`x.rostering.week`](/packs/rostering/tools/#week)

Source: [packs/jobs/blocks/jobs-schedule](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-schedule).
