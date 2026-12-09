---
title: "signage-views"
description: "Signage's views on a wall screen (stage 83 step 5): home (the menu), a message, a timer, the slides and the quiet page."
editUrl: false
---

Signage's views on a wall screen (stage 83 step 5): home (the menu), a message, a timer, the slides and the quiet page. Each is drawn by the screen's page (signage-tv) with its read's answer and the arguments the screen shows, and answers the remote's keys through `onKey`. A timer is its arguments (when it started and paused): the screen counts it, and each start, pause or stop is a new choice of arguments (`select`), so a reload or a second screen shows the same clock.

<img class="cos-screen" src="/screens/signage-views.png" alt="signage-views, drawn with dummy data" width="1264" height="1073" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-views` |
| Files | `views.tsx`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.signage.homeView`](/packs/signage/tools/#homeview)
- [`x.signage.messageView`](/packs/signage/tools/#messageview)
- [`x.signage.timerView`](/packs/signage/tools/#timerview)
- [`x.signage.slidesView`](/packs/signage/tools/#slidesview)
- [`x.signage.idleView`](/packs/signage/tools/#idleview)

Source: [packs/signage/blocks/signage-views](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-views).
