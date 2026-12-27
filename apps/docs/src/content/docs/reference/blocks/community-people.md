---
title: "community-people"
description: "Who is in a group, on the group's own page (stage 159): added by name, and taken out with Undo."
editUrl: false
---

Who is in a group, on the group's own page (stage 159): added by name, and taken out with Undo. A child is never offered: finding one offers their parents, who are then in the group for that child. The host finds, adds and refuses.

<img class="cos-screen" src="/screens/community-people.png" alt="community-people, drawn with dummy data" width="1024" height="339" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-people` |
| Files | `group-people.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.groupPeople`](/packs/community/tools/#grouppeople)
- [`x.community.findPeople`](/packs/community/tools/#findpeople)
- [`x.community.addPerson`](/packs/community/tools/#addperson)
- [`x.community.takeOut`](/packs/community/tools/#takeout)

Source: [packs/community/blocks/community-people](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-people).
