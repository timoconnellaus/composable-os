---
title: "shop-gear"
description: "Gear and hire (agreed mock-up: .kim/mockups/gym/community/gym-screens.html, #gear): who has something of ours and when it is due back, with one press when it is back, and what is kept for a class to hand out."
editUrl: false
---

Gear and hire (agreed mock-up: .kim/mockups/gym/community/gym-screens.html, #gear): who has something of ours and when it is due back, with one press when it is back, and what is kept for a class to hand out. Lending is a panel beside the list. A day's-work screen.

<img class="cos-screen" src="/screens/shop-gear.png" alt="shop-gear, drawn with dummy data" width="1280" height="603" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-gear` |
| Files | `gear.tsx`, `lend.tsx`, `loan.tsx`, `LICENSE` |
| Depends on | [shop-parts](/reference/blocks/shop-parts/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-option-card](/reference/blocks/ui-option-card/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-select](/reference/blocks/ui-select/), [ui-side-dock](/reference/blocks/ui-side-dock/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.whatsOut`](/packs/shop/tools/#whatsout)
- [`x.shop.giveBack`](/packs/shop/tools/#giveback)
- [`x.shop.putBackOut`](/packs/shop/tools/#putbackout)
- [`x.shop.handOut`](/packs/shop/tools/#handout)
- [`x.shop.longer`](/packs/shop/tools/#longer)
- [`x.shop.hireChoices`](/packs/shop/tools/#hirechoices)
- [`x.shop.findPeople`](/packs/shop/tools/#findpeople)
- [`x.shop.lendOne`](/packs/shop/tools/#lendone)
- [`lend.charge`](/reference/operations/lend/#lendcharge)
- [`location.list`](/reference/operations/location/#locationlist)

Source: [packs/shop/blocks/shop-gear](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-gear).
