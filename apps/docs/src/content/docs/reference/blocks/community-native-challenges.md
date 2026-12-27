---
title: "community-native-challenges"
description: "The challenges on Home (stage 184): one card among the posts, a line for each challenge on now, theirs first."
editUrl: false
---

The challenges on Home (stage 184): one card among the posts, a line for each challenge on now, theirs first. Pressing one opens its page. Nothing while there is none. communityPart({ …, cards: [challengesCard({ community, pay, photos, mediaUrl })] }) Drawn from the mock-up .kim/mockups/gym/community/member-app.html (Home).

<img class="cos-screen cos-screen-native" src="/screens/community-native-challenges.png" alt="community-native-challenges, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-native-challenges` |
| Files | `challenges-card.tsx`, `challenge-page.tsx`, `challenge-view.tsx`, `LICENSE` |
| Depends on | [community-native-feed](/reference/blocks/community-native-feed/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-chat](/reference/blocks/native-chat/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.challenges`](/packs/community/tools/#challenges)
- [`x.community.challenge`](/packs/community/tools/#challenge)
- [`x.community.joinChallenge`](/packs/community/tools/#joinchallenge)
- [`x.community.leaveChallenge`](/packs/community/tools/#leavechallenge)
- [`x.community.logNumber`](/packs/community/tools/#lognumber)
- [`x.community.takeOffNumber`](/packs/community/tools/#takeoffnumber)
- [`x.community.showMe`](/packs/community/tools/#showme)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)

Source: [packs/community/blocks/community-native-challenges](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-native-challenges).
