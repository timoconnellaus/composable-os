---
title: "jobs-native-my-day"
description: "My day in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html)."
editUrl: false
---

My day in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html). Hand-written from the shared phone parts (ADR 1770): the day's visits in order from myVisits, each opening its visit (visit.tsx), where the crew starts driving, starts and finishes it. Not on it yet, each waiting on the host: the crew on a visit, the time a visit was started and finished, parts used and photos (stage 104).

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-my-day.png" alt="jobs-native-my-day, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-native-my-day` |
| Files | `my-day.tsx`, `visit.tsx`, `parts.tsx`, `photos.tsx`, `directions.ts`, `reach.ts`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.jobs.myVisits`](/packs/jobs/tools/#myvisits)
- [`x.jobs.markOnTheWay`](/packs/jobs/tools/#markontheway)
- [`x.jobs.markOnSite`](/packs/jobs/tools/#markonsite)
- [`x.jobs.markDone`](/packs/jobs/tools/#markdone)
- [`x.jobs.writeWorkDone`](/packs/jobs/tools/#writeworkdone)
- [`x.jobs.myJob`](/packs/jobs/tools/#myjob)
- [`x.jobs.addMaterial`](/packs/jobs/tools/#addmaterial)
- [`x.jobs.removeMaterial`](/packs/jobs/tools/#removematerial)
- [`x.jobs.addPhoto`](/packs/jobs/tools/#addphoto)

Source: [packs/jobs/blocks/jobs-native-my-day](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-native-my-day).
