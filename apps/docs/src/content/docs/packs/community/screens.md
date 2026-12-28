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
| `chats` | Chats | [community-chats](/reference/blocks/community-chats/) (`GroupChats`) | `community`, 20 | [staffChats](/packs/community/tools/#staffchats), [staffChatOpen](/packs/community/tools/#staffchatopen), [staffSay](/packs/community/tools/#staffsay) |   |
| `people` | People in it | [community-people](/reference/blocks/community-people/) (`GroupPeople`) |   | [groupPeople](/packs/community/tools/#grouppeople), [findPeople](/packs/community/tools/#findpeople), [addPerson](/packs/community/tools/#addperson), [takeOut](/packs/community/tools/#takeout) | `community.group`, tab `overview` |
| `today` | To check in Community | [community-check](/reference/blocks/community-check/) (`ToCheckToday`) |   | [toCheck](/packs/community/tools/#tocheck) |   |
| `challenges` | Challenges | [community-challenges](/reference/blocks/community-challenges/) (`ChallengesScreen`) | `community`, 12 | [challengeList](/packs/community/tools/#challengelist), [challengePeople](/packs/community/tools/#challengepeople), [saveChallenge](/packs/community/tools/#savechallenge), [callOffChallenge](/packs/community/tools/#calloffchallenge), [addToChallenge](/packs/community/tools/#addtochallenge), [takeOutOfChallenge](/packs/community/tools/#takeoutofchallenge), [putCountRight](/packs/community/tools/#putcountright), [messageChallenge](/packs/community/tools/#messagechallenge), [givePrizes](/packs/community/tools/#giveprizes), [shoutOutChallenge](/packs/community/tools/#shoutoutchallenge) |   |
| `posts` | Your posts | [community-posts](/reference/blocks/community-posts/) (`PostsScreen`) | `community`, 15 | [gymPosts](/packs/community/tools/#gymposts), [gymPost](/packs/community/tools/#gympost), [changeGymPost](/packs/community/tools/#changegympost), [takeDownGymPost](/packs/community/tools/#takedowngympost) |   |
| `settings` | Community settings | [community-settings](/reference/blocks/community-settings/) (`CommunitySettings`) | `community`, 90 | [starterWords](/packs/community/tools/#starterwords) |   |

## Blocks

Each drawn with dummy data.

### community-challenges

Web. Challenges, for staff (stage 184): what is on, what is a draft and what is over, each with how many people are in it. [The block](/reference/blocks/community-challenges/).

<img class="cos-screen" src="/screens/community-challenges.png" alt="community-challenges, drawn with dummy data" width="1024" height="668" loading="lazy" decoding="async" />

### community-chats

Web. Chats, for the business's own people (stage 159): every group's chat, read and answered under a first name marked Staff, and the reader's own private chats with the people they look after. [The block](/reference/blocks/community-chats/).

<img class="cos-screen" src="/screens/community-chats.png" alt="community-chats, drawn with dummy data" width="1024" height="795" loading="lazy" decoding="async" />

### community-check

Web. To check (stage 149): what was reported in Community, for those who hold `community:check`. [The block](/reference/blocks/community-check/).

<img class="cos-screen" src="/screens/community-check.png" alt="community-check, drawn with dummy data" width="1024" height="486" loading="lazy" decoding="async" />

### community-native-challenges

Native. The challenges on Home (stage 184): one card among the posts, a line for each challenge on now, theirs first. [The block](/reference/blocks/community-native-challenges/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-challenges.png" alt="community-native-challenges, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-native-chats

Native. The way to Chats from a tab's title (stage 159; the mock-up .kim/mockups/gym/community/member-app.html#home): a speech bubble with how many messages are new. [The block](/reference/blocks/community-native-chats/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-chats.png" alt="community-native-chats, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-native-feed

Native. The community in the app (stages 149 and 156): reads the feed and makes what a person asks for. [The block](/reference/blocks/community-native-feed/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-feed.png" alt="community-native-feed, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-native-seen

Native. "What others see", in Account (stage 156): reads what the person chose and saves each switch as it is pressed. [The block](/reference/blocks/community-native-seen/).

<img class="cos-screen cos-screen-native" src="/screens/community-native-seen.png" alt="community-native-seen, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### community-people

Web. Who is in a group, on the group's own page (stage 159): added by name, and taken out with Undo. [The block](/reference/blocks/community-people/).

<img class="cos-screen" src="/screens/community-people.png" alt="community-people, drawn with dummy data" width="1024" height="339" loading="lazy" decoding="async" />

### community-posts

Web. The business posting to Home (stage 156): to everyone or one group, now or at a time, on top until a day. [The block](/reference/blocks/community-posts/).

<img class="cos-screen" src="/screens/community-posts.png" alt="community-posts, drawn with dummy data" width="768" height="594" loading="lazy" decoding="async" />

### community-settings

Web. Community's settings (stage 149), over core's extensionSettings: a switch or a choice is saved as it is picked, words in a box with Save. [The block](/reference/blocks/community-settings/).

<img class="cos-screen" src="/screens/community-settings.png" alt="community-settings, drawn with dummy data" width="768" height="1583" loading="lazy" decoding="async" />
