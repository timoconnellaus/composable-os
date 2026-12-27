---
title: "programs-native-updates"
description: "A client's updates, opened from Training: answering one a question at a time, reading one that was sent with the coach's reply, and the list of them."
editUrl: false
---

A client's updates, opened from Training: answering one a question at a time, reading one that was sent with the coach's reply, and the list of them. The views are written by hand from the agreed mock-up (update-question-view.tsx, update-sent-view.tsx; ADR 1770); this file holds what they show: the host's reads, what is typed until it is sent, and sending it once.

<img class="cos-screen cos-screen-native" src="/screens/programs-native-updates.png" alt="programs-native-updates, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-updates` |
| Files | `update-flow.tsx`, `update-question-view.tsx`, `update-sent-view.tsx`, `updates-top.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-photos](/reference/blocks/native-photos/) |
| Packages | `@composable-os/client`, `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.updatesMine`](/packs/programs/tools/#updatesmine)
- [`x.programs.updateSend`](/packs/programs/tools/#updatesend)
- [`x.programs.updatesShare`](/packs/programs/tools/#updatesshare)

Source: [packs/programs/blocks/programs-native-updates](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-updates).
