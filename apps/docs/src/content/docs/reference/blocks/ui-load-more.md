---
title: "ui-load-more"
description: "The button that fetches the rest of what is already on the screen: the next page of a list, the earlier messages, the whole of an email (docs/ui-rules.md, U54)."
editUrl: false
---

The button that fetches the rest of what is already on the screen: the next page of a list, the earlier messages, the whole of an email (docs/ui-rules.md, U54). It keeps its words and its width while it fetches, so nothing moves, and it stays where the keyboard is: it is marked disabled for a screen reader and a press does nothing, but it does not lose the focus as a disabled one does.

<img class="cos-screen" src="/screens/ui-load-more.png" alt="ui-load-more, drawn with dummy data" width="480" height="168" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-load-more` |
| Files | `load-more.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-load-more](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-load-more).
