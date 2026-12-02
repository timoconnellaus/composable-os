---
title: "ui-week-calendar"
description: "The calendar of scheduled things (stage 86 step 2, U35: the calendar with its roll): a week of classes, appointments, shifts or an event's sessions, each a block at its time, opening on today."
editUrl: false
---

The calendar of scheduled things (stage 86 step 2, U35: the calendar with its roll): a week of classes, appointments, shifts or an event's sessions, each a block at its time, opening on today. On a laptop it is seven columns against the hours of the day, today's marked and a line at now. On a phone it is a strip of the seven days and the chosen day's things as rows, because seven columns cannot be read at 390 wide (U10, U34.7). Pressing a block or a row opens it where the person is (its roll, in a sheet): the caller's `onOpen`. It lays out and nothing more. The caller says which day each thing is on and its minutes of that day (in the business's zone), draws a block's and a row's contents, and gives every word, date and clock time from its message file and the display helpers (U32).

<img class="cos-screen" src="/screens/ui-week-calendar.png" alt="ui-week-calendar, drawn with dummy data" width="1120" height="1255" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-week-calendar` |
| Files | `week-calendar.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-week-calendar](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-week-calendar).
