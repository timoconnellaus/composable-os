---
title: "programs-native-history"
description: "A person's past sessions, for the mobile app (stage 41; its look stage 96 step 10): newest first by month, each with its day, its name and how many of its sets were logged; pressing one shows it set by set, and pressing a logged set corrects or removes it."
editUrl: false
---

A person's past sessions, for the mobile app (stage 41; its look stage 96 step 10): newest first by month, each with its day, its name and how many of its sets were logged; pressing one shows it set by set, and pressing a logged set corrects or removes it. For a member (their own) or a coach (`personId`, a client's). The views are generated from the design (design/apps/gym.figcraft#106462, #106463, #106464); this file holds their data. It holds no rules: whose sessions they are and what a correction may change are the host's (`x.programs.logUpdate`: the numbers done and effort; `x.programs.logRemove`).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-history.png" alt="programs-native-history, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-history` |
| Files | `history-screen.tsx`, `correct-set-view.tsx`, `history-view.tsx`, `past-session-view.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`my.list`](/reference/operations/my/#mylist)
- [`record.list`](/reference/operations/record/#recordlist)
- [`x.programs.sessionGet`](/packs/programs/tools/#sessionget)
- [`x.programs.logUpdate`](/packs/programs/tools/#logupdate)
- [`x.programs.logRemove`](/packs/programs/tools/#logremove)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)

Source: [packs/programs/blocks/programs-native-history](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-history).
