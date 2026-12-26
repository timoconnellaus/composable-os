---
title: "programs-native-coach-client"
description: "The coach's view of one client, for the staff app (stage 41): their sessions, newest first; pressing one opens it to log on their behalf (`onOpen`, to the session screen with `personId`)."
editUrl: false
---

The coach's view of one client, for the staff app (stage 41): their sessions, newest first; pressing one opens it to log on their behalf (`onOpen`, to the session screen with `personId`). Logging for a client is the host's; the row records the coach. Above them, the client's progress (stage 172): their lifts, tests, body scans and goals (`onProgress`, to the progress screen with `personId`).

<img class="cos-screen cos-screen-native" src="/screens/programs-native-coach-client.png" alt="programs-native-coach-client, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-native-coach-client` |
| Files | `coach-client-screen.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)
- [`x.programs.clientScanAdd`](/packs/programs/tools/#clientscanadd)
- [`x.programs.clientScanRemove`](/packs/programs/tools/#clientscanremove)
- [`x.programs.clientTargetSave`](/packs/programs/tools/#clienttargetsave)
- [`x.programs.clientTargetRemove`](/packs/programs/tools/#clienttargetremove)

Source: [packs/programs/blocks/programs-native-coach-client](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-native-coach-client).
