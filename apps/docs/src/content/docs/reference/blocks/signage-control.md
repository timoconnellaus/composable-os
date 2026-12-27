---
title: "signage-control"
description: "Screens (stage 83 step 5): the business's screens on the wall and what each shows, to change from the admin."
editUrl: false
---

Screens (stage 83 step 5): the business's screens on the wall and what each shows, to change from the admin. A day's-work screen: each screen with what it shows now and who put it there, a button for each view, the running timer's controls, a class program's pages, a message to put up, and each screen's settings (its home view, its quiet hours, how long each slide shows). An admin pairs a new TV here by the code it shows. Everything here is core's screen operations (held to screens:control; pairing to an admin); what a screen may show is the host's.

<img class="cos-screen" src="/screens/signage-control.png" alt="signage-control, drawn with dummy data" width="1024" height="925" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-control` |
| Files | `control.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`screen.list`](/reference/operations/screen/#screenlist)
- [`screen.show`](/reference/operations/screen/#screenshow)
- [`screen.configure`](/reference/operations/screen/#screenconfigure)
- [`screen.pair`](/reference/operations/screen/#screenpair)

Source: [packs/signage/blocks/signage-control](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-control).
