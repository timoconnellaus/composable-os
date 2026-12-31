---
title: "bookings-one-to-one-setup"
description: "One to ones, set up by staff under Class settings: each one there is, and whether customers can book it."
editUrl: false
---

One to ones, set up by staff under Class settings: each one there is, and whether customers can book it. Pressing one opens it to change (edit.tsx). Follows the owner's drawing (.kim/mockups/gym/coaching/, "set-up-a-one-to-one").

<img class="cos-screen" src="/screens/bookings-one-to-one-setup.png" alt="bookings-one-to-one-setup, drawn with dummy data" width="1280" height="290" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [bookings](/packs/bookings/screens/) |
| Add it | `cos add bookings-one-to-one-setup` |
| Files | `setup.tsx`, `edit.tsx`, `at-locations.tsx`, `draft.ts`, `preview.tsx`, `cancelling.tsx`, `cancel-draft.ts`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-different-at](/reference/blocks/ui-different-at/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-needs-pick](/reference/blocks/ui-needs-pick/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-picker](/reference/blocks/ui-picker/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-bookings`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.bookings.oneToOneSetup`](/packs/bookings/tools/#onetoonesetup)
- [`x.bookings.oneToOneSave`](/packs/bookings/tools/#onetoonesave)
- [`settings.get`](/reference/operations/settings/#settingsget)
- [`location.list`](/reference/operations/location/#locationlist)
- [`location.values.list`](/reference/operations/location/#locationvalueslist)
- [`location.values.set`](/reference/operations/location/#locationvaluesset)
- [`needs.choices`](/reference/operations/needs/#needschoices)

Source: [packs/bookings/blocks/bookings-one-to-one-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/bookings/blocks/bookings-one-to-one-setup).
