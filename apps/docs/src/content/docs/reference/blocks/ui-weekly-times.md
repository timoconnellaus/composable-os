---
title: "ui-weekly-times"
description: "When something is on each week (the owner, 2026-12-17): one row per time, with the days it is on as buttons, as a repeating event in a calendar app."
editUrl: false
---

When something is on each week (the owner, 2026-12-17): one row per time, with the days it is on as buttons, as a repeating event in a calendar app. A class at 6 am and 6 pm is two rows, each with its own days. And the day buttons on their own, for one time's days. By hand: the design library no longer draws new parts (2026-12-15).

<img class="cos-screen" src="/screens/ui-weekly-times.png" alt="ui-weekly-times, drawn with dummy data" width="440" height="308" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-weekly-times` |
| Files | `weekly-times.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-weekly-times](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-weekly-times).
