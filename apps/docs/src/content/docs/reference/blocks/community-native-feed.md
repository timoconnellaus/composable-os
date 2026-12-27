---
title: "community-native-feed"
description: "The community in the app (stages 149 and 156): reads the feed and makes what a person asks for."
editUrl: false
---

The community in the app (stages 149 and 156): reads the feed and makes what a person asks for. Who may read and post, what is hidden and the name others see are the host's answers, shown as they come (packs/community, ADR 2090). Views: feed-view.tsx, new-post-view.tsx, groups-view.tsx. home: [communityPart({ community, photos, openNews, coverUrl })] on a tab of the app (Home) &lt;CommunityFeed community={community} /&gt; as a screen of its own Older posts come as the person nears the last one, and stay as they were read until the list is pulled down or something they did changes it: a post that comes in does not move what they read. A post shows at once with Undo for ten seconds, which deletes it. A like shows at the press and is put right by the next read. Reporting and blocking hide the post at once. The words someone is typing are kept here only, and stay when a press is refused or there is no signal.

<img class="cos-screen cos-screen-native" src="/screens/community-native-feed.png" alt="community-native-feed, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-native-feed` |
| Files | `feed-screen.tsx`, `feed-view.tsx`, `post-card.tsx`, `photos.tsx`, `new-post-view.tsx`, `groups-view.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-photos](/reference/blocks/native-photos/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.feed`](/packs/community/tools/#feed)
- [`x.community.comments`](/packs/community/tools/#comments)
- [`x.community.groups`](/packs/community/tools/#groups)
- [`x.community.blocked`](/packs/community/tools/#blocked)
- [`x.community.write`](/packs/community/tools/#write)
- [`x.community.comment`](/packs/community/tools/#comment)
- [`x.community.like`](/packs/community/tools/#like)
- [`x.community.takeBack`](/packs/community/tools/#takeback)
- [`x.community.report`](/packs/community/tools/#report)
- [`x.community.block`](/packs/community/tools/#block)
- [`x.community.unblock`](/packs/community/tools/#unblock)
- [`x.community.join`](/packs/community/tools/#join)
- [`x.community.leave`](/packs/community/tools/#leave)
- [`x.community.rulesRead`](/packs/community/tools/#rulesread)
- [`x.community.askAgain`](/packs/community/tools/#askagain)

Source: [packs/community/blocks/community-native-feed](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-native-feed).
