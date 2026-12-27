---
title: "Community: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `check` | To check | [community-check](/reference/blocks/community-check/) (`ToCheckScreen`) | `community`, 10 | [toCheck](/packs/community/tools/#tocheck), [putBack](/packs/community/tools/#putback) |   |
| `today` | To check in Community | [community-check](/reference/blocks/community-check/) (`ToCheckToday`) |   | [toCheck](/packs/community/tools/#tocheck) |   |
| `posts` | Your posts | [community-posts](/reference/blocks/community-posts/) (`PostsScreen`) | `community`, 15 | [gymPosts](/packs/community/tools/#gymposts), [gymPost](/packs/community/tools/#gympost), [changeGymPost](/packs/community/tools/#changegympost), [takeDownGymPost](/packs/community/tools/#takedowngympost) |   |
| `settings` | Community settings | [community-settings](/reference/blocks/community-settings/) (`CommunitySettings`) | `community`, 90 | [starterWords](/packs/community/tools/#starterwords) |   |

## Blocks

Each drawn with dummy data.

### community-check

Web. To check (stage 149): what was reported in Community, for those who hold `community:check`. [The block](/reference/blocks/community-check/).

<img class="cos-screen" src="/screens/community-check.png" alt="community-check, drawn with dummy data" width="1024" height="486" loading="lazy" decoding="async" />

### community-native-feed

Native. The community in the app (stages 149 and 156): reads the feed and makes what a person asks for. [The block](/reference/blocks/community-native-feed/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-feed.png" alt="community-native-feed, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-native-seen

Native. "What others see", in Account (stage 156): reads what the person chose and saves each switch as it is pressed. [The block](/reference/blocks/community-native-seen/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-seen.png" alt="community-native-seen, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-posts

Web. The business posting to Home (stage 156): to everyone or one group, now or at a time, on top until a day. [The block](/reference/blocks/community-posts/).

<img class="cos-screen" src="/screens/community-posts.png" alt="community-posts, drawn with dummy data" width="768" height="594" loading="lazy" decoding="async" />

### community-settings

Web. Community's settings (stage 149), over core's extensionSettings: a switch or a choice is saved as it is picked, words in a box with Save. [The block](/reference/blocks/community-settings/).

<img class="cos-screen" src="/screens/community-settings.png" alt="community-settings, drawn with dummy data" width="768" height="1083" loading="lazy" decoding="async" />
