---
title: "programs-coach-client"
description: "The coach's view of one client (stage 41): their sessions, newest first, each opened to see what was logged and to log on their behalf, and their progress."
editUrl: false
---

The coach's view of one client (stage 41): their sessions, newest first, each opened to see what was logged and to log on their behalf, and their progress. Built on the web base layer and the session and progress blocks. Logging for a client is the host's (`logAdd` with the session's person; the row records the coach). A client's own workout ("Lower body, own workout") is there to read: it is theirs to change.

<img class="cos-screen" src="/screens/programs-coach-client.png" alt="programs-coach-client, drawn with dummy data" width="880" height="2351" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-coach-client` |
| Files | `coach-client.tsx`, `client-session-view.tsx`, `coach-client-view.tsx`, `log-set-view.tsx`, `LICENSE` |
| Depends on | [programs-parts](/reference/blocks/programs-parts/), [programs-progress](/reference/blocks/programs-progress/), [programs-session](/reference/blocks/programs-session/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-queue](/reference/blocks/ui-queue/), [ui-record](/reference/blocks/ui-record/), [ui-set-line](/reference/blocks/ui-set-line/), [ui-sheet](/reference/blocks/ui-sheet/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`record.list`](/reference/operations/record/#recordlist)
- [`x.programs.clientScanAdd`](/packs/programs/tools/#clientscanadd)
- [`x.programs.clientScanRemove`](/packs/programs/tools/#clientscanremove)
- [`x.programs.clientTargetSave`](/packs/programs/tools/#clienttargetsave)
- [`x.programs.clientTargetRemove`](/packs/programs/tools/#clienttargetremove)

Source: [packs/programs/blocks/programs-coach-client](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-coach-client).
