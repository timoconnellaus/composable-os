---
title: "web-account-changes"
description: "What's changed (stage 188, ADR 2480), for the web: what the business told the signed-in customer in the last year, the newest first."
editUrl: false
---

What's changed (stage 188, ADR 2480), for the web: what the business told the signed-in customer in the last year, the newest first. Opening one shows its words and tells the business it was read, so it isn't sent again. A new price says what they pay now, what they will pay and by when they can leave with no fee, all in the host's words (me.notices.list), with the way to their plan.

<img class="cos-screen" src="/screens/web-account-changes.png" alt="web-account-changes, drawn with dummy data" width="720" height="368" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-changes` |
| Files | `changes.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.notices.list`](/reference/operations/me/#menoticeslist)
- [`me.notices.open`](/reference/operations/me/#menoticesopen)

Source: [blocks/web-account-changes](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-changes).
