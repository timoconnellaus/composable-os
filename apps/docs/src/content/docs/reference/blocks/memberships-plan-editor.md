---
title: "memberships-plan-editor"
description: "Plans and passes (stage 151): every membership plan with its price and how many hold it, and the passes under them."
editUrl: false
---

Plans and passes (stage 151): every membership plan with its price and how many hold it, and the passes under them. A plan opens in the plan editor at the screen's own address (`?record=`, `new` for a new one), a pass in the pass editor (`new-pass` for a new one). The list says a price as members see it. Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "Plans and passes".

<img class="cos-screen" src="/screens/memberships-plan-editor.png" alt="memberships-plan-editor, drawn with dummy data" width="1280" height="2396" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-plan-editor` |
| Files | `plans-and-passes.tsx`, `plan-editor.tsx`, `price-row.tsx`, `joining-fees.tsx`, `cancelling.tsx`, `pausing.tsx`, `sentence.tsx`, `amount-input.tsx`, `plan-preview.tsx`, `pass-editor.tsx`, `pass-preview.tsx`, `pass-type-needs.tsx`, `LICENSE` |
| Depends on | [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-different-at](/reference/blocks/ui-different-at/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-needs-pick](/reference/blocks/ui-needs-pick/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-who-pick](/reference/blocks/ui-who-pick/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.staffPlans`](/packs/memberships/tools/#staffplans)
- [`x.memberships.savePlan`](/packs/memberships/tools/#saveplan)
- [`x.memberships.savePassType`](/packs/memberships/tools/#savepasstype)
- [`record.list`](/reference/operations/record/#recordlist)
- [`needs.choices`](/reference/operations/needs/#needschoices)
- [`proof.kinds`](/reference/operations/proof/#proofkinds)
- [`record.get`](/reference/operations/record/#recordget)
- [`record.update`](/reference/operations/record/#recordupdate)

Source: [packs/memberships/blocks/memberships-plan-editor](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-plan-editor).
