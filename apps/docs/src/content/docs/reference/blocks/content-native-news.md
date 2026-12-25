---
title: "content-native-news"
description: "The newest posts of one category, as a section of a phone app's tab (a gym's Home): its heading and up to three rows, each opening the post to read over the tab."
editUrl: false
---

The newest posts of one category, as a section of a phone app's tab (a gym's Home): its heading and up to three rows, each opening the post to read over the tab. Which posts are published is the host's (`usePosts`: published versions only). A business with no such category, or nothing posted in it yet, has no section at all. Follows the owner's drawing (.kim/mockups/gym/five-tabs/, screen "home"). home: [newsPart({ content, openUrl, mediaUrl, zone })] (memberTabs, of the Bookings pack)

<img class="cos-screen cos-screen-native" src="/screens/content-native-news.png" alt="content-native-news, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [content](/packs/content/screens/) |
| Add it | `cos add content-native-news` |
| Files | `news-part.tsx`, `LICENSE` |
| Depends on | [content-native-post](/reference/blocks/content-native-post/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-content` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`content.get`](/reference/operations/content/#contentget)
- [`content.list`](/reference/operations/content/#contentlist)
- [`x.content.categories`](/packs/content/tools/#categories)

Source: [packs/content/blocks/content-native-news](https://github.com/timoconnellaus/composable-os/tree/main/packs/content/blocks/content-native-news).
