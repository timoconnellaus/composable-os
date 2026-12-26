---
title: "offers-editor"
description: "Offers (stage 170, ADR 2302): every offer with how many used it and what they paid after, in three groups: on sale, drafts and paused ones, and ended ones."
editUrl: false
---

Offers (stage 170, ADR 2302): every offer with how many used it and what they paid after, in three groups: on sale, drafts and paused ones, and ended ones. An offer opens in the offer editor at the screen's own address (`?record=`, `new` for a new one). Drawn from the mock-up .kim/mockups/gym/offers/gym.html, "Offers".

<img class="cos-screen" src="/screens/offers-editor.png" alt="offers-editor, drawn with dummy data" width="1280" height="1088" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [offers](/packs/offers/screens/) |
| Add it | `cos add offers-editor` |
| Files | `offers.tsx`, `offer-editor.tsx`, `offer-preview.tsx`, `LICENSE` |
| Depends on | [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-who-pick](/reference/blocks/ui-who-pick/) |
| Packages | `@composable-os/client`, `@composable-os/pack-offers`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.offers.discounts`](/packs/offers/tools/#discounts)
- [`x.offers.saveOffer`](/packs/offers/tools/#saveoffer)
- [`x.offers.pauseDiscount`](/packs/offers/tools/#pausediscount)
- [`x.offers.endDiscount`](/packs/offers/tools/#enddiscount)
- [`record.list`](/reference/operations/record/#recordlist)
- [`proof.kinds`](/reference/operations/proof/#proofkinds)

Source: [packs/offers/blocks/offers-editor](https://github.com/timoconnellaus/composable-os/tree/main/packs/offers/blocks/offers-editor).
