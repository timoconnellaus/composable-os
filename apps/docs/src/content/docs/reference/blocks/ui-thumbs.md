---
title: "ui-thumbs"
description: "The pictures of what a row is about (stage 86 step 2, U34.1): an order's items, shown as people know them."
editUrl: false
---

The pictures of what a row is about (stage 86 step 2, U34.1): an order's items, shown as people know them. Up to `max` small pictures side by side, then "+2" for the rest; a thing with no picture shows `fallback` (an icon) in its place, so rows stay in line. The pictures say nothing a screen reader needs twice: the row's words name the items, so they are hidden from it unless `label` names the group.

<img class="cos-screen" src="/screens/ui-thumbs.png" alt="ui-thumbs, drawn with dummy data" width="480" height="256" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-thumbs` |
| Files | `thumbs.tsx`, `LICENSE` |
| Depends on | [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-thumbs](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-thumbs).
