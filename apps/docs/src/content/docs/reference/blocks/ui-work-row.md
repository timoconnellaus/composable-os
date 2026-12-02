---
title: "ui-work-row"
description: "The row of a day's-work screen (stage 86 step 2, U34, U35): one row for a class, a name on a roll, an order to send, a thing waiting on Today."
editUrl: false
---

The row of a day's-work screen (stage 86 step 2, U34, U35): one row for a class, a name on a roll, an order to send, a thing waiting on Today. Two lines, the first what it is and the second what a person needs to act on it; a quiet figure at the end ("12 / 16"); the action on the row (U30). Pressing the row opens it where the person is (its sheet), never a page. It keeps its two lines at a phone's width: the words truncate, the action never wraps under them. `WorkList` is the list, `WorkGroup` a headed part of it ("Now", "Next", "Earlier") and `WorkSummary` the line over a queue ("6 to send · the oldest has waited 3 days"). Every word comes in from the caller's message file (U32).

<img class="cos-screen" src="/screens/ui-work-row.png" alt="ui-work-row, drawn with dummy data" width="720" height="646" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-work-row` |
| Files | `work-row.tsx`, `LICENSE` |
| Depends on | [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-work-row](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-work-row).
