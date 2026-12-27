---
title: "memberships-native-mine"
description: "A member's memberships and passes in the gym's app (stage 32b), and their section of the app's My account (stage 48): what each allows, what is left this week, this month or in all (the host's count), when it stops or expires, a child's the gym linked to them under the child's name (decision 8), and their membership's billing state in words through My account's one subscriptions part (`native-account-subscriptions`), with a plan change or a pause waiting and \"Manage on the website\" (`onManage`, which the account shell gives)."
editUrl: false
---

A member's memberships and passes in the gym's app (stage 32b), and their section of the app's My account (stage 48): what each allows, what is left this week, this month or in all (the host's count), when it stops or expires, a child's the gym linked to them under the child's name (decision 8), and their membership's billing state in words through My account's one subscriptions part (`native-account-subscriptions`), with a plan change or a pause waiting and "Manage on the website" (`onManage`, which the account shell gives). They cancel here, on a screen that says the last day and what is still to pay first, and can stay after all until then (stage 161, ADR 2212). They pause here too, come back early, make it longer or ask staff, on a screen of its own (stage 162, ADR 2221). Joining, buying a pass, changing plan and the card are on the web only (`noPurchase`: the block lint refuses a billing operation or a purchase here). Cooling off (stage 44 step 7, ADR 0647) too: while the host says a new member may end their membership for a full refund, the app says until when and that it is done on the website; a membership ended that way says where its refund is. The window is the host's, never the app's.

<img class="cos-screen cos-screen-native" src="/screens/memberships-native-mine.png" alt="memberships-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-native-mine` |
| Files | `mine-screen.tsx`, `cancel-screen.tsx`, `pause-screen.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-account-subscriptions](/reference/blocks/native-account-subscriptions/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.mine`](/packs/memberships/tools/#mine)
- [`me.family`](/reference/operations/me/#mefamily)
- [`subscription.list`](/reference/operations/subscription/#subscriptionlist)
- [`subscription.coolingOff`](/reference/operations/subscription/#subscriptioncoolingoff)
- [`subscription.leaving`](/reference/operations/subscription/#subscriptionleaving)
- [`subscription.cancel`](/reference/operations/subscription/#subscriptioncancel)
- [`subscription.resume`](/reference/operations/subscription/#subscriptionresume)
- [`subscription.pausing`](/reference/operations/subscription/#subscriptionpausing)
- [`subscription.pause`](/reference/operations/subscription/#subscriptionpause)
- [`subscription.unpause`](/reference/operations/subscription/#subscriptionunpause)
- [`subscription.pauseUntil`](/reference/operations/subscription/#subscriptionpauseuntil)
- [`subscription.pauseAsk`](/reference/operations/subscription/#subscriptionpauseask)

Source: [packs/memberships/blocks/memberships-native-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-native-mine).
