---
title: "memberships-plans"
description: "Joining a gym on its site (stage 32b, plan prices stage 151): the membership plans on sale, each with its lowest price as the business shows it, and a plan's own page: what it gives, its prices as choices with their contract, what is paid today and after, and Join."
editUrl: false
---

Joining a gym on its site (stage 32b, plan prices stage 151): the membership plans on sale, each with its lowest price as the business shows it, and a plan's own page: what it gives, its prices as choices with their contract, what is paid today and after, and Join. What a price comes to is the host's (`useQuote`, `subscription.quote`), and it keeps to the same when they join; whether the trial is given, and the payment page, are the host's too (`useSubscribe`, `subscription.start`): one trial per person per plan object, signed in. A price paid once upfront is an order (`useBuyPlan`). The membership is granted by the host once the provider confirms. A plan whose price is hidden says to contact the business. Web only. Drawn from the mock-up .kim/mockups/gym/plan-prices/member.html, "Plans" and a plan. A guest who wants the trial confirms their address with a code here, on the plan, when the app passes `signIn` (the web sign-in block's two calls), and goes on to the provider's page signed in, with the trial (ADR 0459). Whether a new address gets a code is the host's. What must be agreed to first (stage 44: the membership terms, a waiver) is the host's answer too: when "Join" is refused with it, the documents are shown inline (the web-agree block's step) and "Join" is tried again. A visitor's agreements travel in subscription.start, held in memory until then; a member's are recorded as they agree. A minor is told a parent or guardian buys it. A plan may be for some ages (stage 144; agreed mock-up: .kim/mockups/gym/ages/member.html): it says so, and the host goes by the age of the person who will hold it. A member with no date of birth is asked for it here, once. One it is not for is told why and shown the plans that are, and a parent sees the plans for each child linked to them, joins the child and pays: the child holds it (stage 163, ADR 2231). Where a parent signs first (ADR 2232), they sign here and the join goes on. A plan or a price may be for some people only, and may have an offer (stage 170; agreed mock-up: .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open says how, and an offer's price stands beside the usual one with what follows it. The host decides who fits and what is paid; a promo code is priced by it before anything is started.

<img class="cos-screen" src="/screens/memberships-plans.png" alt="memberships-plans, drawn with dummy data" width="720" height="1189" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-plans` |
| Files | `plans.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-radio-group](/reference/blocks/ui-radio-group/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [web-who-can](/reference/blocks/web-who-can/), [ui-alert](/reference/blocks/ui-alert/), [web-family](/reference/blocks/web-family/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.plans`](/packs/memberships/tools/#plans)
- [`subscription.quote`](/reference/operations/subscription/#subscriptionquote)
- [`subscription.start`](/reference/operations/subscription/#subscriptionstart)
- [`x.memberships.buyPlan`](/packs/memberships/tools/#buyplan)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`agreement.guestVersions`](/reference/operations/agreement/#agreementguestversions)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)

Source: [packs/memberships/blocks/memberships-plans](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-plans).
