---
title: "community-chats"
description: "Chats, for the business's own people (stage 159): every group's chat, read and answered under a first name marked Staff, and the reader's own private chats with the people they look after."
editUrl: false
---

Chats, for the business's own people (stage 159): every group's chat, read and answered under a first name marked Staff, and the reader's own private chats with the people they look after. The host says which there are and who may write; an open one is read again every few seconds. A message kept its own name, so pressing Send twice says it once.

<img class="cos-screen" src="/screens/community-chats.png" alt="community-chats, drawn with dummy data" width="1024" height="795" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-chats` |
| Files | `chats-screen.tsx`, `chats-view.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-avatar](/reference/blocks/ui-avatar/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-conversation](/reference/blocks/ui-conversation/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-load-more](/reference/blocks/ui-load-more/), [ui-message-writer](/reference/blocks/ui-message-writer/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.staffChats`](/packs/community/tools/#staffchats)
- [`x.community.staffChatOpen`](/packs/community/tools/#staffchatopen)
- [`x.community.staffSay`](/packs/community/tools/#staffsay)
- [`x.community.toCheck`](/packs/community/tools/#tocheck)
- [`photo.open`](/reference/operations/photo/#photoopen)
- [`chat.list`](/reference/operations/chat/#chatlist)
- [`chat.get`](/reference/operations/chat/#chatget)
- [`chat.send`](/reference/operations/chat/#chatsend)
- [`chat.markRead`](/reference/operations/chat/#chatmarkread)

Source: [packs/community/blocks/community-chats](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-chats).
