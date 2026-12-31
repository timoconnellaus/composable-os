---
title: "shop-parts"
description: "Parts the shop's staff screens share (stage 185): what was just done with its Undo, finding a person, and which location is looked at."
editUrl: false
---

Parts the shop's staff screens share (stage 185): what was just done with its Undo, finding a person, and which location is looked at.

<img class="cos-screen" src="/screens/shop-parts.png" alt="shop-parts, drawn with dummy data" width="480" height="264" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-parts` |
| Files | `parts.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-select](/reference/blocks/ui-select/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.findPeople`](/packs/shop/tools/#findpeople)
- [`location.list`](/reference/operations/location/#locationlist)

Source: [packs/shop/blocks/shop-parts](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-parts).
