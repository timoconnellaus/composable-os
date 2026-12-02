---
title: "ui-queue"
description: "A queue (stage 86 Parts F and G; the \"queue\" pattern of U35; D1 to D4): what waits, in its order, each row with its action in place."
editUrl: false
---

A queue (stage 86 Parts F and G; the "queue" pattern of U35; D1 to D4): what waits, in its order, each row with its action in place. A header says how many wait and in what order; a row is a main line, a quiet line under it and the action at its end (a `RowAction`), struck through while its action is held (U20); the whole row opens its sheet (U30), a 44px target (D4, U10). What is done is behind the switch, and a queue cut short ends in "N more". Plain text throughout: colour is the caller's, for what needs attention only (U34.8). It fetches nothing and holds no words: every label comes in from the caller's message file (U32). What a queue reads and how it groups is the client package's (`queueModel`, `queueQuery`, `groupQueue`, `actionFor`).

<img class="cos-screen" src="/screens/ui-queue.png" alt="ui-queue, drawn with dummy data" width="760" height="997" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-queue` |
| Files | `queue.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-queue](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-queue).
