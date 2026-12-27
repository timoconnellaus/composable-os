---
title: "memberships-passes"
description: "Buying a pass on a gym's site (stage 32b): the pass types on sale (class packs, drop-ins, an intro offer) with the host's price, what each gives and how long it is valid, and a button that starts the order and opens the payment provider's page."
editUrl: false
---

Buying a pass on a gym's site (stage 32b): the pass types on sale (class packs, drop-ins, an intro offer) with the host's price, what each gives and how long it is valid, and a button that starts the order and opens the payment provider's page. The price, whether it is on sale, and the intro offer's one per person are the host's (`x.memberships.buy`, the host's order): a guest is refused an intro offer and told to sign in, and a second one is refused, whatever this shows. The pass is granted by the host once the provider confirms the payment. Web only. What must be agreed to first (stage 44: the terms, a waiver) is the host's answer too: when "Buy" is refused with it, the documents are shown inline (the web-agree block's step) and "Buy" is tried again. A visitor's agreements travel in the buying call, held in memory until then; a member's are recorded as they agree. A minor is told a parent or guardian buys it. A pass may be for some ages (stage 144): it says so, a member with no date of birth is asked for it here, once, and one it is not for is told why, by the host. Its buyer may pick its first day, and is told of a day pass that it can't be paused or cancelled before they pay (stage 182). A pass may be for some people only and may have an offer (stage 170): one for others is left out, one they could open says how, and its price stands beside the usual one. A promo code is priced by the host before anything is started.

<img class="cos-screen" src="/screens/memberships-passes.png" alt="memberships-passes, drawn with dummy data" width="720" height="1201" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-passes` |
| Files | `passes.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-offer-price](/reference/blocks/ui-offer-price/), [ui-select](/reference/blocks/ui-select/), [web-agree](/reference/blocks/web-agree/), [web-pay](/reference/blocks/web-pay/), [web-birth-date](/reference/blocks/web-birth-date/), [web-who-can](/reference/blocks/web-who-can/), [web-family](/reference/blocks/web-family/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.memberships.passTypes`](/packs/memberships/tools/#passtypes)
- [`x.memberships.buy`](/packs/memberships/tools/#buy)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`agreement.guestVersions`](/reference/operations/agreement/#agreementguestversions)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.family`](/reference/operations/me/#mefamily)

Source: [packs/memberships/blocks/memberships-passes](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-passes).
