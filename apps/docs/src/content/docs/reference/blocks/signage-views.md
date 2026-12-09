---
title: "signage-views"
description: "Signage's views on a wall screen (stage 83 step 5), ported from the first gym's TV as it is today: its home tiles, the timer's setup and big clock, a message, the slides, and the quiet page; and what runs over any view: the timer's strip and chip, its menu, the \"are you sure?\" dialog and a word for a moment."
editUrl: false
---

Signage's views on a wall screen (stage 83 step 5), ported from the first gym's TV as it is today: its home tiles, the timer's setup and big clock, a message, the slides, and the quiet page; and what runs over any view: the timer's strip and chip, its menu, the "are you sure?" dialog and a word for a moment. The same layouts, sizes and behaviour; the brand is the host's (its name and logo) and the colours are the wall's theme (restyle ui-wall). Sized in rem: the screen's page sets the root to a hundredth of its 16:9 frame's width, so 1rem is the gym's --u. The TV's page (signage-tv) answers the remote for these (client/tv.ts) and hands each its focus in `screen.focus`; a view here only draws.

<img class="cos-screen" src="/screens/signage-views.png" alt="signage-views, drawn with dummy data" width="1264" height="1073" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-views` |
| Files | `views.tsx`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.signage.homeView`](/packs/signage/tools/#homeview)
- [`x.signage.messageView`](/packs/signage/tools/#messageview)
- [`x.signage.timerView`](/packs/signage/tools/#timerview)
- [`x.signage.slidesView`](/packs/signage/tools/#slidesview)
- [`x.signage.idleView`](/packs/signage/tools/#idleview)

Source: [packs/signage/blocks/signage-views](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-views).
