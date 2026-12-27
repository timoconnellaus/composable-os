---
title: "memberships-queue"
description: "The memberships that need someone, for the staff who look after them: failed payments, first payments not made, memberships set to end and paused ones."
editUrl: false
---

The memberships that need someone, for the staff who look after them: failed payments, first payments not made, memberships set to end and paused ones.

<img class="cos-screen" src="/screens/memberships-queue.png" alt="memberships-queue, drawn with dummy data" width="1024" height="927" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [memberships](/packs/memberships/screens/) |
| Add it | `cos add memberships-queue` |
| Files | `queue-view.tsx`, `leave-requests.tsx`, `pause-requests.tsx`, `request-proof.tsx`, `queue-rows.ts`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-at-width](/reference/blocks/ui-at-width/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-option-card](/reference/blocks/ui-option-card/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-paper](/reference/blocks/ui-paper/), [ui-queue](/reference/blocks/ui-queue/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-record](/reference/blocks/ui-record/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-sheet](/reference/blocks/ui-sheet/), [ui-side-panel](/reference/blocks/ui-side-panel/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-memberships` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`subscription.list`](/reference/operations/subscription/#subscriptionlist)
- [`person.list`](/reference/operations/person/#personlist)
- [`subscription.leavingRequests`](/reference/operations/subscription/#subscriptionleavingrequests)
- [`subscription.leavingAnswer`](/reference/operations/subscription/#subscriptionleavinganswer)
- [`subscription.pauseAsks`](/reference/operations/subscription/#subscriptionpauseasks)
- [`subscription.pauseAnswer`](/reference/operations/subscription/#subscriptionpauseanswer)
- [`subscription.pausing`](/reference/operations/subscription/#subscriptionpausing)
- [`photo.open`](/reference/operations/photo/#photoopen)

Source: [packs/memberships/blocks/memberships-queue](https://github.com/timoconnellaus/composable-os/tree/main/packs/memberships/blocks/memberships-queue).
