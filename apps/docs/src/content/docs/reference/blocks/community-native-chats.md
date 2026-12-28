---
title: "community-native-chats"
description: "The way to Chats from a tab's title (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#home): a speech bubble with how many messages are new."
editUrl: false
---

The way to Chats from a tab's title (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#home): a speech bubble with how many messages are new.

<img class="cos-screen cos-screen-native" src="/screens/community-native-chats.png" alt="community-native-chats, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-native-chats` |
| Files | `chats-button.tsx`, `chats-part.tsx`, `chats-screen.tsx`, `group-chat.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-chat](/reference/blocks/native-chat/), [native-photos](/reference/blocks/native-photos/), [community-native-feed](/reference/blocks/community-native-feed/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.chats`](/packs/community/tools/#chats)
- [`x.community.chat`](/packs/community/tools/#chat)
- [`x.community.say`](/packs/community/tools/#say)
- [`x.community.unsend`](/packs/community/tools/#unsend)
- [`x.community.likeMessage`](/packs/community/tools/#likemessage)
- [`x.community.readChat`](/packs/community/tools/#readchat)
- [`x.community.chatAlerts`](/packs/community/tools/#chatalerts)
- [`x.community.report`](/packs/community/tools/#report)
- [`x.community.block`](/packs/community/tools/#block)
- [`x.community.leave`](/packs/community/tools/#leave)
- [`x.community.rulesRead`](/packs/community/tools/#rulesread)

Source: [packs/community/blocks/community-native-chats](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-native-chats).
