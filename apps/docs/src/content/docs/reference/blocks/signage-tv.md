---
title: "signage-tv"
description: "The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws."
editUrl: false
---

The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws. A TV with no credential shows a code to pair with; once paired, the page reads what the screen shows (`screen.current`, live), reads that view with exactly the arguments shown, and draws it with the view's block, whichever pack's it is. A timer may run over the view (`over`): a strip under a view that keeps room for it (a class's program), a chip in the corner of any other. The remote is the first gym's TV's, ported (client/tv.ts): the home's tiles, the timer's setup and clock, OK over a class's program for the timer menu, "are you sure?" before a running timer is stopped, reset or replaced, the sound, the beeps; another pack's view answers its own keys first. A choice is drawn at once and put on the screen by the host a moment later (`screen.select`; a burst of presses on one view is one call). Offline, the TV keeps going on its own and keeps its latest choice; back online it sends it with the version it was made on, and the host refuses it if staff changed the screen meanwhile (`screen_moved`): what staff did stays. What a screen may read and choose is the host's: this page only asks.

<img class="cos-screen" src="/screens/signage-tv.png" alt="signage-tv, drawn with dummy data" width="1280" height="730" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-tv` |
| Files | `screen-page.tsx`, `beep.ts`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/), [signage-views](/reference/blocks/signage-views/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`screen.current`](/reference/operations/screen/#screencurrent)
- [`screen.select`](/reference/operations/screen/#screenselect)
- [`screen.pairStart`](/reference/operations/screen/#screenpairstart)
- [`screen.pairPoll`](/reference/operations/screen/#screenpairpoll)

Source: [packs/signage/blocks/signage-tv](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-tv).
