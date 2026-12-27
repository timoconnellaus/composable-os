---
title: "rostering-certificates"
description: "Certificates, for whoever rosters (stage 186, ADR 2460): the work ahead that needs a stand-in, then everybody in groups by what needs doing first (missing, to check, runs out soon, fine), and one person opened from their row."
editUrl: false
---

Certificates, for whoever rosters (stage 186, ADR 2460): the work ahead that needs a stand-in, then everybody in groups by what needs doing first (missing, to check, runs out soon, fine), and one person opened from their row. How each stands is the host's answer; this only groups it. Drawn in .kim/mockups/gym/coach-pages/, `certificates-3`.

<img class="cos-screen" src="/screens/rostering-certificates.png" alt="rostering-certificates, drawn with dummy data" width="900" height="587" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [rostering](/packs/rostering/screens/) |
| Add it | `cos add rostering-certificates` |
| Files | `certificates.tsx`, `hold-form.tsx`, `my-certificates.tsx`, `parts.tsx`, `person.tsx`, `setup-form.tsx`, `setup.tsx`, `LICENSE` |
| Depends on | [rostering-week](/reference/blocks/rostering-week/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-picker](/reference/blocks/ui-picker/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-switch](/reference/blocks/ui-switch/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-rostering`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`x.rostering.week`](/packs/rostering/tools/#week)
- [`x.rostering.candidates`](/packs/rostering/tools/#candidates)
- [`x.rostering.assign`](/packs/rostering/tools/#assign)
- [`x.rostering.follow`](/packs/rostering/tools/#follow)
- [`x.rostering.offer`](/packs/rostering/tools/#offer)
- [`x.rostering.markNotWorked`](/packs/rostering/tools/#marknotworked)
- [`x.rostering.certificatesAsked`](/packs/rostering/tools/#certificatesasked)
- [`x.rostering.certificateSave`](/packs/rostering/tools/#certificatesave)
- [`x.rostering.certificateRemove`](/packs/rostering/tools/#certificateremove)
- [`x.rostering.certificatesTeam`](/packs/rostering/tools/#certificatesteam)
- [`x.rostering.certificatesPerson`](/packs/rostering/tools/#certificatesperson)
- [`x.rostering.certificateHold`](/packs/rostering/tools/#certificatehold)
- [`x.rostering.certificateCheck`](/packs/rostering/tools/#certificatecheck)
- [`x.rostering.certificateShow`](/packs/rostering/tools/#certificateshow)
- [`x.rostering.certificateDrop`](/packs/rostering/tools/#certificatedrop)
- [`extensionSettings.update`](/reference/operations/extensionsettings/#extensionsettingsupdate)

Source: [packs/rostering/blocks/rostering-certificates](https://github.com/timoconnellaus/composable-os/tree/main/packs/rostering/blocks/rostering-certificates).
