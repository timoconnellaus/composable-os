---
title: "ui-page-skeleton"
description: "What a page, or a block that is a page's main part, shows while it loads: the shape of what is coming, never waiting words (docs/ui-rules.md, U54; ADR 2900)."
editUrl: false
---

What a page, or a block that is a page's main part, shows while it loads: the shape of what is coming, never waiting words (docs/ui-rules.md, U54; ADR 2900). One component and a few shapes, so every page of a kind waits the same way: if (board.isPending) return &lt;PageSkeleton shape="board" /&gt;; The page it stands in gives it its padding, so it brings none. It is a status for a screen reader ("Loading Enquiries"), its blocks are hidden from one, and they hold still for a person who asks for less motion.

<img class="cos-screen" src="/screens/ui-page-skeleton.png" alt="ui-page-skeleton, drawn with dummy data" width="1100" height="3721" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-page-skeleton` |
| Files | `page-skeleton.tsx`, `LICENSE` |
| Depends on | [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-page-skeleton](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-page-skeleton).
