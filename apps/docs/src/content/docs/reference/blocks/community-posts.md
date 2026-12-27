---
title: "community-posts"
description: "The business posting to Home (stage 156): to everyone or one group, now or at a time, on top until a day."
editUrl: false
---

The business posting to Home (stage 156): to everyone or one group, now or at a time, on top until a day. The host holds a post written for later back until its time, and says what may still be changed; this shows its answers. A photo is sent as it is picked, by the staff member's own session, and waits for the post.

<img class="cos-screen" src="/screens/community-posts.png" alt="community-posts, drawn with dummy data" width="768" height="594" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-posts` |
| Files | `posts-screen.tsx`, `posts-view.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.gymPosts`](/packs/community/tools/#gymposts)
- [`x.community.gymPost`](/packs/community/tools/#gympost)
- [`x.community.changeGymPost`](/packs/community/tools/#changegympost)
- [`x.community.takeDownGymPost`](/packs/community/tools/#takedowngympost)
- [`photo.checkUpload`](/reference/operations/photo/#photocheckupload)

Source: [packs/community/blocks/community-posts](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-posts).
