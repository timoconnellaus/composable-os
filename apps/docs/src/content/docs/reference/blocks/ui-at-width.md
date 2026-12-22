---
title: "ui-at-width"
description: "What a screen draws at one width only where a class cannot hide it: a part open in a portal (a sheet, a dialog) is drawn outside the screen, beyond the reach of md:hidden on the screen."
editUrl: false
---

What a screen draws at one width only where a class cannot hide it: a part open in a portal (a sheet, a dialog) is drawn outside the screen, beyond the reach of md:hidden on the screen. The generator (design/tools/gen.mjs) wraps such a part in it when a screen's phone and desk frames draw it differently, so only the one for the window's width is open.

<img class="cos-screen" src="/screens/ui-at-width.png" alt="ui-at-width, drawn with dummy data" width="480" height="94" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-at-width` |
| Files | `at-width.tsx`, `LICENSE` |
| Depends on | [ui-hooks](/reference/blocks/ui-hooks/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-at-width](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-at-width).
