---
title: "native-account-changes"
description: "What's changed (stage 188, ADR 2480), for the mobile app: what the business told the signed-in customer in the last year, the newest first, each opening on its words."
editUrl: false
---

What's changed (stage 188, ADR 2480), for the mobile app: what the business told the signed-in customer in the last year, the newest first, each opening on its words. Opening one tells the business it was read, so it isn't sent again. A new price says what they pay now, what they will pay and by when they can leave with no fee, all in the host's words (me.notices.list), with the way to their plan. A pressed alert opens the one it is about (`at`).

<img class="cos-screen cos-screen-native" src="/screens/native-account-changes.png" alt="native-account-changes, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account-changes` |
| Files | `changes.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.notices.list`](/reference/operations/me/#menoticeslist)
- [`me.notices.open`](/reference/operations/me/#menoticesopen)

Source: [blocks/native-account-changes](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account-changes).
