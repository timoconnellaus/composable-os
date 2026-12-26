---
title: "native-chat"
description: "An open chat's page (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#run): who it is with along the top, what was said, and the box to write in along the foot, over the keyboard."
editUrl: false
---

An open chat's page (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#run): who it is with along the top, what was said, and the box to write in along the foot, over the keyboard. It opens at the newest message and stays there as more come, unless someone has scrolled up to read. It takes the whole phone: the app's tab bar is away while it is open.

<img class="cos-screen cos-screen-native" src="/screens/native-chat.png" alt="native-chat, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-chat` |
| Files | `chat-page.tsx`, `chat-row.tsx`, `message-sheet.tsx`, `messages.tsx`, `private-chat.tsx`, `use-kept.ts`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`chat.mine`](/reference/operations/chat/#chatmine)
- [`chat.get`](/reference/operations/chat/#chatget)
- [`chat.send`](/reference/operations/chat/#chatsend)
- [`chat.markRead`](/reference/operations/chat/#chatmarkread)
- [`chat.report`](/reference/operations/chat/#chatreport)

Source: [blocks/native-chat](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-chat).
