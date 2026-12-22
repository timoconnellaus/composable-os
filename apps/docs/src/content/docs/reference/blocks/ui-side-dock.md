---
title: "ui-side-dock"
description: "The place beside a page where a panel opens (the owner, 2026-12-17): the page narrows to make room, so what is being changed and what it is part of are both in sight and in use."
editUrl: false
---

The place beside a page where a panel opens (the owner, 2026-12-17): the page narrows to make room, so what is being changed and what it is part of are both in sight and in use. Where there is no room for both, the panel is a sheet over the page, as before. `SideDock` goes around the page. Inside it, `DockPanel` and the ItemSheet open beside the page. By hand: the design library no longer draws new parts (2026-12-15).

<img class="cos-screen" src="/screens/ui-side-dock.png" alt="ui-side-dock, drawn with dummy data" width="1280" height="432" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-side-dock` |
| Files | `side-dock.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react`, `radix-ui` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-side-dock](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-side-dock).
