---
title: "programs-today"
description: "A member's day (stage 41): their own sessions on a date, each opened to do it."
editUrl: false
---

A member's day (stage 41): their own sessions on a date, each opened to do it. Built on the web base layer and the session block. Which sessions are theirs is the host's (`useToday`).

<img class="cos-screen" src="/screens/programs-today.png" alt="programs-today, drawn with dummy data" width="880" height="1708" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-today` |
| Files | `today.tsx`, `starts.tsx`, `LICENSE` |
| Depends on | [programs-session](/reference/blocks/programs-session/), [ui-button](/reference/blocks/ui-button/), [ui-input](/reference/blocks/ui-input/), [ui-field](/reference/blocks/ui-field/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-programs` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.today`](/packs/programs/tools/#today)
- [`x.programs.startsMine`](/packs/programs/tools/#startsmine)
- [`x.programs.keyDateSet`](/packs/programs/tools/#keydateset)

Source: [packs/programs/blocks/programs-today](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-today).
