---
title: "community-challenges"
description: "Challenges, for staff (stage 184): what is on, what is a draft and what is over, each with how many people are in it."
editUrl: false
---

Challenges, for staff (stage 184): what is on, what is a draft and what is over, each with how many people are in it. One opens at the screen's own address (`?record=`, `new` for a new one): a draft in its editor, any other with the people in it. What counts and who may join is the host's.

<img class="cos-screen" src="/screens/community-challenges.png" alt="community-challenges, drawn with dummy data" width="1024" height="668" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-challenges` |
| Files | `challenges-screen.tsx`, `challenge-editor.tsx`, `challenge-preview.tsx`, `challenge-people.tsx`, `challenge-boxes.tsx`, `print-list.ts`, `LICENSE` |
| Depends on | [ui-ages-pick](/reference/blocks/ui-ages-pick/), [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-let-past](/reference/blocks/ui-let-past/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-queue](/reference/blocks/ui-queue/), [ui-search-select](/reference/blocks/ui-search-select/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [ui-who-pick](/reference/blocks/ui-who-pick/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.challengeList`](/packs/community/tools/#challengelist)
- [`x.community.challengePeople`](/packs/community/tools/#challengepeople)
- [`x.community.saveChallenge`](/packs/community/tools/#savechallenge)
- [`x.community.callOffChallenge`](/packs/community/tools/#calloffchallenge)
- [`x.community.addToChallenge`](/packs/community/tools/#addtochallenge)
- [`x.community.takeOutOfChallenge`](/packs/community/tools/#takeoutofchallenge)
- [`x.community.putCountRight`](/packs/community/tools/#putcountright)
- [`x.community.messageChallenge`](/packs/community/tools/#messagechallenge)
- [`x.community.givePrizes`](/packs/community/tools/#giveprizes)
- [`x.community.undoPrize`](/packs/community/tools/#undoprize)
- [`x.community.shoutOutChallenge`](/packs/community/tools/#shoutoutchallenge)
- [`record.list`](/reference/operations/record/#recordlist)
- [`media.list`](/reference/operations/media/#medialist)
- [`person.find`](/reference/operations/person/#personfind)
- [`proof.kinds`](/reference/operations/proof/#proofkinds)

Source: [packs/community/blocks/community-challenges](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-challenges).
