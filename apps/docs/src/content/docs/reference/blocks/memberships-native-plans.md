---
title: "memberships-native-plans"
description: "The membership plans in the gym's app (stage 151): the plans on sale under their headings, and one plan's page with its prices to compare and what the one chosen comes to today and after, in the host's words (`subscription.quote`), and the passes with theirs."
editUrl: false
---

The membership plans in the gym's app (stage 151): the plans on sale under their headings, and one plan's page with its prices to compare and what the one chosen comes to today and after, in the host's words (`subscription.quote`), and the passes with theirs. Joining and buying are done here where the app was given `pay` and the business takes cards in it (stage 171, sell-in-app.tsx); else, and for a plan with online courses in it, on the website, which `onJoin` opens. Nothing here changes a subscription somebody has. A plan with no price shown says to ask. A plan, a price or a pass may be for some people only and may have an offer (stage 170; agreed mock-up: .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open asks for their card or postcode here, and an offer's price is said with the usual one and what follows it.

<img class="cos-screen cos-screen-native" src="/screens/memberships-native-plans.png" alt="memberships-native-plans, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-native-plans` |
| Files | `plans-screen.tsx`, `LICENSE`, `sell-in-app.tsx` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-who-can](/reference/blocks/native-who-can/), [native-family](/reference/blocks/native-family/), [native-agree](/reference/blocks/native-agree/), [native-birth-date](/reference/blocks/native-birth-date/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.plans`](/packs/memberships/tools/#plans)
- [`subscription.quote`](/reference/operations/subscription/#subscriptionquote)
- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)
- [`me.family`](/reference/operations/me/#mefamily)
- [`x.memberships.passTypes`](/packs/memberships/tools/#passtypes)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)
- [`order.startInApp`](/reference/operations/order/#orderstartinapp)
- [`subscription.startInApp`](/reference/operations/subscription/#subscriptionstartinapp)
- [`subscription.inAppState`](/reference/operations/subscription/#subscriptioninappstate)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)

Source: [packs/memberships/blocks/memberships-native-plans](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-native-plans).
