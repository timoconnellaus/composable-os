---
title: "shop-hire-setup"
description: "What people can hire (stage 185): each kind of gear or set of lockers with how many are out, and the panel one is added or changed in."
editUrl: false
---

What people can hire (stage 185): each kind of gear or set of lockers with how many are out, and the panel one is added or changed in. A set-up page. No drawing shows it: it follows "What each one needs" (bookings-bring-setup), the screen the same business sets gear up on.

<img class="cos-screen" src="/screens/shop-hire-setup.png" alt="shop-hire-setup, drawn with dummy data" width="1280" height="380" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [shop](/packs/shop/screens/) |
| Add it | `cos add shop-hire-setup` |
| Files | `setup.tsx`, `sheet.tsx`, `draft.ts`, `LICENSE` |
| Depends on | [shop-parts](/reference/blocks/shop-parts/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-picker](/reference/blocks/ui-picker/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-shop`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.shop.hires`](/packs/shop/tools/#hires)
- [`x.shop.saveHire`](/packs/shop/tools/#savehire)
- [`record.update`](/reference/operations/record/#recordupdate)
- [`location.list`](/reference/operations/location/#locationlist)

Source: [packs/shop/blocks/shop-hire-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/shop/blocks/shop-hire-setup).
