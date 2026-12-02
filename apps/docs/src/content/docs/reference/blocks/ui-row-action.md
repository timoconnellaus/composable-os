---
title: "ui-row-action"
description: "An item's action in place, on its row (stage 86 Part F, U20, U30): one button, one tap, with undo."
editUrl: false
---

An item's action in place, on its row (stage 86 Part F, U20, U30): one button, one tap, with undo. A move that can be reversed is made at once and undone by its reverse; a final move (an order marked sent) is held for a few seconds with "Undo", then made, and sent at once when the page hides. A refusal shows on the row. Every word comes in from the caller's message file (U32).

<img class="cos-screen" src="/screens/ui-row-action.png" alt="ui-row-action, drawn with dummy data" width="760" height="668" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-row-action` |
| Files | `row-action.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-field](/reference/blocks/ui-field/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react`, `sonner` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-row-action](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-row-action).
