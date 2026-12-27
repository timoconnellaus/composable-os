---
title: "rostering-home"
description: "Team home (stage 96 step 4): what the team needs from the office today."
editUrl: false
---

Team home (stage 96 step 4): what the team needs from the office today. Tiles for who is working today, the timesheets and the time off waiting, and last week's rostered hours; then the time off to answer, the timesheets to approve and who is away this week. The view (home-view.tsx) draws it; this file holds its data: the host's own reads (x.rostering.me, week, timeWaiting, leavePending, awayList), nothing worked out here that the host decides. Times are the business's (the roster's zone), never the device's.

<img class="cos-screen" src="/screens/rostering-home.png" alt="rostering-home, drawn with dummy data" width="1440" height="1045" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [rostering](/packs/rostering/screens/) |
| Add it | `cos add rostering-home` |
| Files | `home.tsx`, `home-view.tsx`, `LICENSE` |
| Depends on | [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-today](/reference/blocks/ui-today/) |
| Packages | `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`x.rostering.week`](/packs/rostering/tools/#week)
- [`x.rostering.timeWaiting`](/packs/rostering/tools/#timewaiting)
- [`x.rostering.leavePending`](/packs/rostering/tools/#leavepending)
- [`x.rostering.awayList`](/packs/rostering/tools/#awaylist)

Source: [packs/rostering/blocks/rostering-home](https://github.com/timoconnellaus/composable-os/tree/main/packs/rostering/blocks/rostering-home).
