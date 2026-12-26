---
title: "memberships-native-plans"
description: "The membership plans in the gym's app (stage 151): the plans on sale under their headings, and one plan's page with its prices to compare and what the one chosen comes to today and after, in the host's words (`subscription.quote`)."
editUrl: false
---

The membership plans in the gym's app (stage 151): the plans on sale under their headings, and one plan's page with its prices to compare and what the one chosen comes to today and after, in the host's words (`subscription.quote`). Joining is done on the website, which `onJoin` opens: no operation here starts or changes a subscription. A plan with no price shown says to ask. A plan or a price may be for some people only and may have an offer (stage 170; agreed mock-up: .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open asks for their card or postcode here, and an offer's price is said with the usual one and what follows it.

<img class="cos-screen cos-screen-native" src="/screens/memberships-native-plans.png" alt="memberships-native-plans, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-native-plans` |
| Files | `plans-screen.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-who-can](/reference/blocks/native-who-can/), [native-family](/reference/blocks/native-family/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.plans`](/packs/memberships/tools/#plans)
- [`subscription.quote`](/reference/operations/subscription/#subscriptionquote)
- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)
- [`me.family`](/reference/operations/me/#mefamily)

Source: [packs/memberships/blocks/memberships-native-plans](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-native-plans).
