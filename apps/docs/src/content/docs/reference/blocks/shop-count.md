---
title: "shop-count"
description: "Counting the shelf on a phone (stage 185): how many of each there are in big numbers, a plus, a minus and one Save."
editUrl: false
---

Counting the shelf on a phone (stage 185): how many of each there are in big numbers, a plus, a minus and one Save. What is saved is how far each number moved, so two people counting at once both land. Its panel says whether a thing is counted and when staff are told.

<img class="cos-screen" src="/screens/shop-count.png" alt="shop-count, drawn with dummy data" width="390" height="889" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-count` |
| Files | `count.tsx`, `settings.tsx`, `LICENSE` |
| Depends on | [shop-parts](/reference/blocks/shop-parts/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-side-dock](/reference/blocks/ui-side-dock/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.shelf`](/packs/shop/tools/#shelf)
- [`stock.adjust`](/reference/operations/stock/#stockadjust)
- [`stock.count`](/reference/operations/stock/#stockcount)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`location.list`](/reference/operations/location/#locationlist)

Source: [packs/shop/blocks/shop-count](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-count).
