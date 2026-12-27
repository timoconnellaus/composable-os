---
title: "jobs-schedule"
description: "The day by crew (stage 96 step 3; by crew since stage 104 step 7, ADR 1381): the day's visits in one column per crew on them (and per person on no crew), placed by the clock, with the hours down the side and a line at now."
editUrl: false
---

The day by crew (stage 96 step 3; by crew since stage 104 step 7, ADR 1381): the day's visits in one column per crew on them (and per person on no crew), placed by the clock, with the hours down the side and a line at now. On a phone, one crew's day at a time, chosen above. A column is headed with the crew's name and who is on its visits that day. The page is generated from the design (day-view.tsx); the day itself is drawn here, by hand from the design's draft, as it places visits by time. Who goes where is the roster's: each visit is its crew's places on it (shifts of jobs.assignment, ADR 0621), read through Rostering's week for the day. The runs between visits (drives, breaks, the order to go in) are planned by a later stage (Plan the day waits), so none is drawn.

<img class="cos-screen" src="/screens/jobs-schedule.png" alt="jobs-schedule, drawn with dummy data" width="1280" height="923" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-schedule` |
| Files | `day.tsx`, `day-view.tsx`, `book.tsx`, `book-view.tsx`, `move.tsx`, `week.tsx`, `week-view.tsx`, `new-job.tsx`, `schedule.tsx`, `LICENSE` |
| Depends on | [jobs-parts](/reference/blocks/jobs-parts/), [ui-address-field](/reference/blocks/ui-address-field/), [ui-alert](/reference/blocks/ui-alert/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-option-card](/reference/blocks/ui-option-card/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-party-card](/reference/blocks/ui-party-card/), [ui-places](/reference/blocks/ui-places/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-record](/reference/blocks/ui-record/), [ui-schedule](/reference/blocks/ui-schedule/), [ui-select](/reference/blocks/ui-select/), [ui-separator](/reference/blocks/ui-separator/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-switch](/reference/blocks/ui-switch/), [ui-tabs](/reference/blocks/ui-tabs/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-told-card](/reference/blocks/ui-told-card/), [ui-utils](/reference/blocks/ui-utils/), [ui-week](/reference/blocks/ui-week/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs`, `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`x.rostering.week`](/packs/rostering/tools/#week)
- [`x.rostering.people`](/packs/rostering/tools/#people)
- [`record.list`](/reference/operations/record/#recordlist)
- [`x.jobs.jobSummary`](/packs/jobs/tools/#jobsummary)
- [`x.jobs.bookVisit`](/packs/jobs/tools/#bookvisit)
- [`x.jobs.moveVisit`](/packs/jobs/tools/#movevisit)
- [`x.jobs.moveTimes`](/packs/jobs/tools/#movetimes)
- [`x.jobs.cancelVisit`](/packs/jobs/tools/#cancelvisit)
- [`x.jobs.assignCrew`](/packs/jobs/tools/#assigncrew)
- [`x.jobs.assignCrewTeam`](/packs/jobs/tools/#assigncrewteam)
- [`x.jobs.removeCrew`](/packs/jobs/tools/#removecrew)
- [`x.jobs.bookDays`](/packs/jobs/tools/#bookdays)
- [`x.jobs.crewDays`](/packs/jobs/tools/#crewdays)
- [`x.jobs.visitsToArrange`](/packs/jobs/tools/#visitstoarrange)
- [`x.jobs.enquire`](/packs/jobs/tools/#enquire)

Source: [packs/jobs/blocks/jobs-schedule](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-schedule).
