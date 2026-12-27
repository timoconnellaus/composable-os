---
title: "Memberships: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `holdings` | What they hold | [memberships-staff-holdings](/reference/blocks/memberships-staff-holdings/) (`PersonMemberships`) |   | [holdings](/packs/memberships/tools/#holdings), [givePass](/packs/memberships/tools/#givepass), [movePass](/packs/memberships/tools/#movepass) | `person`, tab `overview` |
| `queue` | To sort | [memberships-queue](/reference/blocks/memberships-queue/) (`MembershipsQueue`) | `people`, 20 | [holdings](/packs/memberships/tools/#holdings) |   |
| `plans` | Plans and passes | [memberships-plan-editor](/reference/blocks/memberships-plan-editor/) (`PlansAndPasses`) | `people`, 30 | [staffPlans](/packs/memberships/tools/#staffplans), [savePlan](/packs/memberships/tools/#saveplan), [savePassType](/packs/memberships/tools/#savepasstype) |   |
| `passTypeNeeds` | Who can have it | [memberships-plan-editor](/reference/blocks/memberships-plan-editor/) (`PassTypeNeeds`) |   |  writes `memberships.passtype` | `memberships.passtype`, tab `overview` |

## Blocks

Each drawn with dummy data.

### memberships-mine

Web. A member's memberships and passes on the gym's site (stage 32b), and their section of My account (stage 48): what each allows, when it stops or expires, and what is left this week, this month or in all, from the host's count (`x.memberships.mine`, `allowance.get`); a child's the gym linked to them too (decision 8: a parent sees a child's memberships and passes), each under the child's name; and their membership subscriptions, through My account's one subscriptions part (`web-account-subscriptions`): cancel it on its own screen, which says the last day and what is still to pay first (cancel-membership.tsx, stage 161), keep it going, confirm a payment that waits on them, and here a change of plan (the host decides: an upgrade now, its prorated charge on the card, or a downgrade from the next period). [The block](/reference/blocks/memberships-mine/).

<img class="cos-screen" src="/screens/memberships-mine.png" alt="memberships-mine, drawn with dummy data" width="720" height="868" loading="lazy" decoding="async" />

### memberships-native-mine

Native. A member's memberships and passes in the gym's app (stage 32b), and their section of the app's My account (stage 48): what each allows, what is left this week, this month or in all (the host's count), when it stops or expires, a child's the gym linked to them under the child's name (decision 8), and their membership's billing state in words through My account's one subscriptions part (`native-account-subscriptions`), with a plan change or a pause waiting and "Manage on the website" (`onManage`, which the account shell gives). [The block](/reference/blocks/memberships-native-mine/).

<img class="cos-screen cos-screen-native" src="/screens/memberships-native-mine.png" alt="memberships-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### memberships-native-plans

Native. The membership plans in the gym's app (stage 151): the plans on sale under their headings, and one plan's page with its prices to compare and what the one chosen comes to today and after, in the host's words (`subscription.quote`), and the passes with theirs. [The block](/reference/blocks/memberships-native-plans/).

<img class="cos-screen cos-screen-native" src="/screens/memberships-native-plans.png" alt="memberships-native-plans, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### memberships-passes

Web. Buying a pass on a gym's site (stage 32b): the pass types on sale (class packs, drop-ins, an intro offer) with the host's price, what each gives and how long it is valid, and a button that starts the order and opens the payment provider's page. [The block](/reference/blocks/memberships-passes/).

<img class="cos-screen" src="/screens/memberships-passes.png" alt="memberships-passes, drawn with dummy data" width="720" height="1201" loading="lazy" decoding="async" />

### memberships-plan-editor

Web. Plans and passes (stage 151): every membership plan with its price and how many hold it, and the passes under them. [The block](/reference/blocks/memberships-plan-editor/).

<img class="cos-screen" src="/screens/memberships-plan-editor.png" alt="memberships-plan-editor, drawn with dummy data" width="1280" height="2019" loading="lazy" decoding="async" />

### memberships-plans

Web. Joining a gym on its site (stage 32b, plan prices stage 151): the membership plans on sale, each with its lowest price as the business shows it, and a plan's own page: what it gives, its prices as choices with their contract, what is paid today and after, and Join. [The block](/reference/blocks/memberships-plans/).

<img class="cos-screen" src="/screens/memberships-plans.png" alt="memberships-plans, drawn with dummy data" width="720" height="1189" loading="lazy" decoding="async" />

### memberships-queue

Web. The memberships that need someone, for the staff who look after them: failed payments, first payments not made, memberships set to end and paused ones. [The block](/reference/blocks/memberships-queue/).

<img class="cos-screen" src="/screens/memberships-queue.png" alt="memberships-queue, drawn with dummy data" width="1024" height="817" loading="lazy" decoding="async" />

### memberships-staff-holdings

Web. For staff (stage 32b): one person's memberships and passes, with what each allows and what is left, as the host counts it; giving a pass by hand or voiding one given by hand, with a reason; and pausing their membership for a set time or ending a pause (stage 32b, decision 10: the host holds the plan's shortest and longest pause and asks the provider; the membership shows paused once the provider confirms). [The block](/reference/blocks/memberships-staff-holdings/).

<img class="cos-screen" src="/screens/memberships-staff-holdings.png" alt="memberships-staff-holdings, drawn with dummy data" width="720" height="1430" loading="lazy" decoding="async" />
