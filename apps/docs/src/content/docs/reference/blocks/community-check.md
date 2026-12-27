---
title: "community-check"
description: "To check (stage 149): what was reported in Community, for those who hold `community:check`."
editUrl: false
---

To check (stage 149): what was reported in Community, for those who hold `community:check`. The host says what waits and who may answer; this reads it, opens one, and sends the answer. On Today it is a short list that shows nothing when nothing waits.

<img class="cos-screen" src="/screens/community-check.png" alt="community-check, drawn with dummy data" width="1024" height="486" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-check` |
| Files | `check-screen.tsx`, `check-view.tsx`, `LICENSE` |
| Depends on | [ui-avatar](/reference/blocks/ui-avatar/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-today](/reference/blocks/ui-today/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.toCheck`](/packs/community/tools/#tocheck)
- [`x.community.checkItem`](/packs/community/tools/#checkitem)
- [`x.community.removeIt`](/packs/community/tools/#removeit)
- [`x.community.putBack`](/packs/community/tools/#putback)
- [`x.community.removeAndPause`](/packs/community/tools/#removeandpause)
- [`photo.toCheck`](/reference/operations/photo/#phototocheck)
- [`photo.putBack`](/reference/operations/photo/#photoputback)
- [`photo.remove`](/reference/operations/photo/#photoremove)

Source: [packs/community/blocks/community-check](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-check).
