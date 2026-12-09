---
title: "ui-wall"
description: "The parts of a wall screen (stage 83 step 5): what every view on a TV draws the same way, whichever pack's it is: the header with the time, the remote's keys at the foot, an empty state, the time ticking, and a view's keys handed to the page."
editUrl: false
---

The parts of a wall screen (stage 83 step 5): what every view on a TV draws the same way, whichever pack's it is: the header with the time, the remote's keys at the foot, an empty state, the time ticking, and a view's keys handed to the page. Sized in rem: the screen's page sets the root size to a hundredth of its 16:9 frame's width, so a view looks the same on any TV. Colours are the page's variables (--wall-accent and the inks), restyled with the page. The time is written by the display helpers (`formatClock`) where it is used: this part only lays it out.

<img class="cos-screen" src="/screens/ui-wall.png" alt="ui-wall, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-wall` |
| Files | `wall.tsx`, `LICENSE` |
| Depends on | nothing |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-wall](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-wall).
