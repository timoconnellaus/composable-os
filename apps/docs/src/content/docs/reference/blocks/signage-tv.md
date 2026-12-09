---
title: "signage-tv"
description: "The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws."
editUrl: false
---

The TV's page (stage 83 step 5; ADRs 1030 and 1032): what the desk origin's /screen draws. A TV with no credential shows a code to pair with; once paired, the page reads what the screen shows (`screen.current`, live: it hears at once when staff or its remote change it), reads that view with exactly the arguments shown, and draws it with the view's block, whichever pack's it is. The remote: the page hands each key to the view first (paging a class's program, running the timer), and does Back itself (to the screen's home view, then its menu). A view the screen may choose itself is drawn at once and put on the screen a moment after the keys stop (`screen.select`), so a burst of presses is one call. In its quiet hours the screen shows its quiet page, until someone presses a key. What a screen may read and choose is the host's: this page only asks.

<img class="cos-screen" src="/screens/signage-tv.png" alt="signage-tv, drawn with dummy data" width="1280" height="730" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-tv` |
| Files | `screen-page.tsx`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/), [signage-views](/reference/blocks/signage-views/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`screen.current`](/reference/operations/screen/#screencurrent)
- [`screen.select`](/reference/operations/screen/#screenselect)
- [`screen.pairStart`](/reference/operations/screen/#screenpairstart)
- [`screen.pairPoll`](/reference/operations/screen/#screenpairpoll)

Source: [packs/signage/blocks/signage-tv](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-tv).
