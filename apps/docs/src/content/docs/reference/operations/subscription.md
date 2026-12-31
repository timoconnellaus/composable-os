---
title: "subscription.* operations"
description: "The core operations named subscription.*"
sidebar:
  label: "subscription"
editUrl: false
---

## subscription.cancel

Leave a subscription. The host works out the last day: when what is paid (or the trial) runs out, or after the notice agreed to at joining; until then it carries on and is charged as usual, the last payment only for the days used. Leaving inside a contract may cost what was agreed (`subscription.leaving` says the last day, every payment to come and the fee first). A signed-in customer cancels their own, whatever the business has set: when only staff can end the contract, or for a reason that makes it free (`freeReason`, with a photo as `proof`), it is sent to staff as a request and nothing is charged for leaving meanwhile. Staff cancel any, with subscriptions:manage: on a day they choose (`endsOn`), without the fee (`leaveOutFee`), or at once (`now`), when nothing more is charged and nothing refunded. Ending one that is paused ends the pause. Bookings it pays for after the last day are cancelled. It can be undone until the last day (subscription.resume). Asked of the payment provider: the subscription shows it once the provider confirms. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `now`, `endsOn`, `leaveOutFee` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `reason` | string |   | min length 1, max length 500 | Why, in the person's words |
| `how` | `"notice"`, `"contract"` |   |   | notice (the default): after the notice; contract: when the contract ends, no fee |
| `freeReason` | string |   | min length 1, max length 60 | One of the plan's reasons that make leaving free |
| `proof` | string |   | min length 1, max length 64 | The private file that proves it, from photo.upload |
| `seen` | object |   |   | What the person was shown: refused when it is no longer what it comes to |
| `seen.lastDay` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The last day, in the business's calendar |
| `seen.total` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `now` | boolean |   | default `false` | Staff only: end it now instead of when its period ends |
| `endsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Staff only: the last day, on or after the paid period's end |
| `leaveOutFee` | boolean |   |   | Staff only: no leaving fee for this person |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `requested` | `true` | yes |   | Asked of the provider; the subscription shows it once the provider confirms |
| `state` | `"asked"`, `"leaving"`, `"ended"` |   |   | asked: staff answer first; leaving: it ends on lastDay; ended: at once |
| `lastDay` | string or null |   |   |   |
| `fee` | number |   |   | The leaving fee, in minor units |
| `asked` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | Whether the payment provider has the last day: sent; pending: it waits for approval; refused, or unknown (no clear answer): the host asks again every hour; null: not asked yet |

## subscription.change

Move a subscription to another plan of the same kind (a membership from 3 a week to unlimited). A dearer plan is an upgrade: it takes effect now, and the payment provider charges the rest of the current period at once, prorated; the new plan applies only once that charge is paid, so nothing is given that was not paid for. A cheaper (or same-priced) plan, or one paid at another time (monthly instead of every 2 weeks), is a downgrade: nothing is refunded or prorated, the customer keeps the current plan until its period ends, and the new price is charged from the next period. What the subscription grants (a membership's classes) follows the plan when it takes effect. Only an active subscription not set to end, with no other change waiting. A signed-in customer changes their own, to a plan on sale; staff any, with subscriptions:manage. Asked of the payment provider: the subscription shows the change once the provider confirms it. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `anyway` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `planId` | string | yes | min length 1, max length 64 | The plan to move to (a record of the same object) |
| `priceId` | string |   | min length 1, max length 64 | Which of that plan's prices; needed when it has several |
| `reason` | string |   | min length 1, max length 500, default `"Changed by the payer"` | Why |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `changeId` | string | yes |   |   |
| `kind` | `"upgrade"`, `"downgrade"` | yes |   |   |
| `effectiveAt` | string or null | yes |   | When a downgrade takes effect (the period's end); null for an upgrade: once paid |
| `amount` | number | yes |   | The new plan's price per period, minor units, tax included |
| `interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `intervalCount` | number | yes |   |   |
| `currency` | string | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"`, `"not_needed"` | yes |   | sent: the provider was asked; unknown: it may or may not have been (its next event decides); not_needed: the same price, nothing to ask |
| `requested` | `true` | yes |   |   |

## subscription.change.withdraw

Withdraw a subscription's plan change that has not taken effect: one stuck waiting for the payment provider, one whose outcome is unknown, or a downgrade waiting for its period (undo it). A downgrade the provider may already show is put back there: the old price from the next invoice, nothing prorated. An upgrade's pending charge is voided at the provider, so it can no longer be paid (with nothing pending there, it was voided or expired already). The change closes only once the provider is asked; refused or unknown, it stays open and is asked again. A pause is ended with subscription.unpause. Staff only, with subscriptions:manage. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `reason` | string | yes | min length 1, max length 500 | Why |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `changeId` | string | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"`, `"not_needed"` | yes |   |   |

## subscription.coolingOff

Whether each subscription may be ended in its cooling-off period for a full refund: the business's setting (whole days, 0 off), counted from when the payment provider confirmed it to the end of the last day in the business's time zone, for a membership started as new only (not a pass, not one moved over with a continuation offer), once per person. Also says how far a cooling off asked for has got and where its refunds are. The host decides; an app shows the button only when `offered`. A signed-in customer asks about the subscriptions they pay for only; another's is not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes | at least 1, at most 20 | Up to 20 subscriptions |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].subscriptionId` | string | yes |   |   |
| `items[].offered` | boolean | yes |   | The payer may end it now for a full refund (cooling off) |
| `items[].why` | `"not_covered"`, `"off"`, `"continuation"`, `"ended"`, `"window_passed"`, `"used"`, `"nothing_paid"` or null | yes |   | Why not: not_covered (the plan has no cooling off), off (the business set none), continuation (not started here as a new one), ended, window_passed, used (once per person), nothing_paid (a free trial: an ordinary cancel ends it at no charge) |
| `items[].days` | number | yes |   | The cooling-off days that apply; 0 when none |
| `items[].until` | string or null | yes |   | The last day of the window (YYYY-MM-DD, the business's time zone) |
| `items[].endsAt` | string or null | yes |   | The moment the window closes |
| `items[].refund` | number | yes |   | What a cooling off asked now owes back, not yet refunded, in minor units |
| `items[].kept` | number | yes |   | Joining fees the business keeps, in minor units: not given back |
| `items[].currency` | string | yes |   |   |
| `items[].coolOff` | object or null | yes |   | A cooling off asked for, and how far it has got |
| `items[].coolOff.state` | `"asked"`, `"ended"`, `"lapsed"` | yes |   | asked: open until its deadline (any end of the subscription by then is its end); ended: it ended (or staff finished it) and its refunds are owed; lapsed: its deadline passed (or its waiting cancel was turned down, or the end was not its): nothing owed as cooled off, and the ordinary cancel works again |
| `items[].coolOff.asked` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of the latest ask of the provider |
| `items[].coolOff.askedBy` | `"payer"`, `"staff"` | yes |   |   |
| `items[].coolOff.askedAt` | string | yes |   |   |
| `items[].coolOff.deadline` | string | yes |   | Open until then: the ask plus the approval expiry (7 days) |
| `items[].coolOff.endedAt` | string or null | yes |   |   |
| `items[].coolOff.finished` | boolean | yes |   | Staff finished a lapsed one |
| `items[].coolOff.finishing` | `"asked"`, `"sent"`, `"pending"`, `"unknown"`, `"stuck"` or null | yes |   | Staff asked to finish a lapsed one, not yet confirmed: asked or unknown (the host asks the provider again), sent (waiting for the provider's end), pending (waiting for a person at the payments gatekeeper), stuck (it could not be done; admins were told) |
| `items[].coolOff.waiting` | boolean | yes |   | A cancel of it waits for a person at the payments gatekeeper: nobody may ask again until it is approved or turned down |
| `items[].coolOff.lapsedBecause` | `"deadline"`, `"action"`, `"end_time"`, `"used"` or null | yes |   |   |
| `items[].coolOff.askAgain` | boolean | yes |   | The caller may ask the provider again now (the customer inside the period, staff before the deadline), or (staff) finish a lapsed one |
| `items[].coolOff.open` | boolean | yes |   | Open, before its deadline: the ordinary cancel waits |
| `items[].coolOff.staffTold` | boolean | yes |   | Admins were told it is stuck or lapsed |
| `items[].coolOff.paid` | number | yes |   | What it owes (or would, if it ended now): paid on or before the end of the period, plus paid after the ask and by the end, in minor units |
| `items[].coolOff.refunded` | number | yes |   | What has been refunded of that so far, in minor units |
| `items[].coolOff.refunds` | `"waiting"`, `"refunded"`, `"held"` or null | yes |   | Once ended: waiting (each refund waits for a person who may refund), refunded, or held (a refund was not approved or could not be asked: staff refund it from the order) |

## subscription.coolOff

End a subscription in its cooling-off period, for a full refund of what was paid in it (subscription.coolingOff says whether it may be, and what it owes). Ended at the payment provider now: nothing more is charged, and what it gives stops once the provider confirms. Then each order paid up to the end of the period, and between the ask and the end, is owed back in full, whatever was used; each waits for a person with orders:refund to approve it. The bookings ahead the membership paid for are cancelled as the business's. Refused for a plan with no cooling off, a membership moved over with a continuation offer, a customer who has cooled off before, while nothing has been paid (a free trial: cancel instead), and after the period unless one was asked in it. An ask inside the period opens it for 7 days; any end in that time is the cooling off's, and at its deadline it lapses (the ordinary cancel works again). A signed-in customer ends their own (the one they pay for, a child's included) and asks again only inside the period; staff any, with subscriptions:manage, ask again until the deadline, and finish a lapsed one (only what was paid in the period is owed, once the provider confirms the membership ended). Each ask reads the provider first and is a new request to it; nothing is done twice. Refused while a cancel of it waits for a person at the payments gatekeeper. A person decides, never an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"asked"`, `"ended"`, `"lapsed"` | yes |   | asked: open; ended: it ended (or was finished) and its refunds are owed; lapsed: staff asked to finish it and the provider has not confirmed the end yet |
| `asked` | `"sent"`, `"pending"`, `"unknown"` or null | yes |   | sent: the provider was asked to end it; pending: it waits for a person at the payments gatekeeper; unknown: it may or may not have reached it (its next event decides; staff are told) |
| `refund` | number | yes |   | Paid and not refunded so far, in minor units: owed back |
| `currency` | string | yes |   |   |

## subscription.coolOffRelease

The host's follow-up for a membership ended in its cooling-off period: cancels the next bookings ahead it paid for, as the business's, until none is left. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `released` | number | yes |   |   |
| `left` | boolean | yes |   |   |

## subscription.coolOffSweep

The host's minute step for cooling offs: one whose call to the payment provider was lost or never made is resolved from the provider's read or asked again (the same ask) until its deadline; at the deadline, or once its latest waiting cancel is rejected or expires with none still waiting, or once its holder has used theirs on another, an open one lapses (every waiting cancel rejected, admins told once); staff's finish of a lapsed one is asked again, waited for, or marked stuck with admins told; then the summary emails. Bounded; nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `resolved` | number | yes |   |   |
| `asked` | number | yes |   |   |
| `told` | number | yes |   |   |
| `unread` | number | yes |   |   |
| `lapsed` | number | yes |   |   |
| `mailed` | number | yes |   |   |

## subscription.dealSweep

The host's daily look at what a membership's price stands on: ends proof whose last day has passed, tells people four weeks before theirs ends, and works out the next payment of each membership on a price or an offer that can stop being theirs. Bounded; nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ended` | number | yes |   | Proofs ended |
| `told` | number | yes |   | People told theirs ends soon |
| `looked` | number | yes |   | Memberships looked at |
| `changed` | number | yes |   | Memberships whose next payment changed |

## subscription.get

Get one subscription: its plan, price per period, state (trial, active, past due, ended…), the current period and whether it ends when that period does. A signed-in customer gets the subscriptions they pay for only; anyone else's is not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"incomplete"`, `"expired"`, `"trialing"`, `"active"`, `"past_due"`, `"unpaid"`, `"paused"`, `"ended"` | yes |   |   |
| `planObject` | string | yes |   |   |
| `planId` | string | yes |   |   |
| `planTitle` | string | yes |   |   |
| `amount` | number | yes |   | The price of one period, in the currency's minor unit, tax included |
| `currency` | string | yes |   |   |
| `interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `intervalCount` | number | yes |   | Paid every this many of `interval` (2 with week: 2 weeks) |
| `priceId` | string or null | yes |   | The plan's price it was agreed at, when it has several |
| `committedUntil` | string or null | yes |   | The contract's last moment; null with no contract |
| `movesAt` | string or null | yes |   | When its price moves to `movesTo`, as agreed at joining; null: it does not |
| `movesTo` | object or null | yes |   | The price it moves to at `movesAt` |
| `movesTo.amount` | number | yes |   |   |
| `movesTo.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `movesTo.intervalCount` | number | yes |   |   |
| `taxed` | boolean | yes |   |   |
| `trialEnd` | string or null | yes |   |   |
| `currentPeriodStart` | string or null | yes |   |   |
| `currentPeriodEnd` | string or null | yes |   | When the current paid period (or trial) ends: the next charge |
| `cancelAtPeriodEnd` | boolean | yes |   | Set to end when the current period ends |
| `cancelAt` | string or null | yes |   | A date it is set to end on at the provider (its dashboard), or null |
| `canceledAt` | string or null | yes |   |   |
| `endedAt` | string or null | yes |   |   |
| `actionUrl` | string or null | yes |   | The provider's page to confirm a renewal on, while one waits |
| `createdAt` | string | yes |   |   |
| `holderPersonId` | string or null | yes |   |   |
| `payerPersonId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `endReason` | string or null |   |   |   |
| `failingSince` | string or null |   |   |   |
| `change` | object or null |   |   | A plan change or a pause asked for and not yet over, or the pause it is in |
| `change.id` | string | yes |   |   |
| `change.kind` | `"upgrade"`, `"downgrade"`, `"pause"`, `"move"` | yes |   | move: the price agreed at joining to follow a short one, asked for by the host |
| `change.state` | `"requested"`, `"waiting"`, `"applied"`, `"lapsed"`, `"withdrawn"` | yes |   | requested: asked of the provider (an upgrade waits for its charge to be paid); waiting: a downgrade from the next period, or a pause not yet started; applied: the pause it is in; lapsed: an upgrade whose charge was never paid |
| `change.toPlanId` | string or null | yes |   |   |
| `change.toPlanTitle` | string or null | yes |   |   |
| `change.toAmount` | number or null | yes |   |   |
| `change.toInterval` | `"week"`, `"month"`, `"year"` or null | yes |   |   |
| `change.toIntervalCount` | number or null | yes |   |   |
| `change.pauseFrom` | string or null | yes |   |   |
| `change.pauseUntil` | string or null | yes |   | When a pause ends and the provider charges again |
| `change.effectiveAt` | string or null | yes |   | When a downgrade takes effect (its period's end) |
| `change.requestedAt` | string | yes |   |   |
| `change.callOutcome` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of asking the provider: unknown means it may or may not have reached it, and the provider's next event decides; staff can withdraw it |
| `change.actionUrl` | string or null | yes |   | The provider's page to confirm an upgrade's charge, while it waits |
| `change.endOutcome` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of ending a pause early: refused or unknown, ask again |

## subscription.inAppState

How a plan the signed-in customer started in the phone app stands: `to_pay` (its page is still open), `paying` (the payment provider has it and the host is waiting to hear), `paid` (the plan is theirs) or `gone` (the page was closed for good). With `waits`, nothing is charged until its holder can train (a health answer). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | subscriptionId, as the start gave |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"to_pay"`, `"paying"`, `"paid"`, `"gone"` | yes |   |   |
| `waits` | boolean | yes |   | The first payment starts when its holder can train |

## subscription.leaving

What leaving a subscription takes, before anybody asks: the notice and fee agreed to at joining, the last day if they left today, every payment until then by date, the leaving fee, the reasons that make it free and the bookings that would be cancelled; and for somebody already leaving, their last day and what is still to pay. A signed-in customer reads their own. Why they leave, their proof and staff's answer are for staff with subscriptions:manage. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes | at least 1, at most 20 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].terms` | object or null | yes |   | What they agreed to when they joined, whatever the plan says now |
| `items[].terms.notice` | object or null | yes |   |   |
| `items[].terms.notice.unit` | `"days"`, `"weeks"`, `"months"`, `"payments"` | yes |   |   |
| `items[].terms.notice.count` | number | yes |   |   |
| `items[].terms.early` | object or null | yes |   | Leaving inside the contract; null: nothing is asked |
| `items[].terms.early.how` | `"staff"`, `"free"`, `"amount"`, `"share"` | yes |   |   |
| `items[].terms.early.amount` | number |   |   | Minor units, or what is left if that is less |
| `items[].terms.early.percent` | number |   |   | Of what is left to pay |
| `items[].terms.reasons` | array of string | yes |   | What makes it free, with proof |
| `items[].freeBefore` | string or null | yes |   | They were told of a new price: before this day they leave with no notice and no fee, whatever the terms say |
| `items[].committedUntil` | string or null | yes |   | The contract's last moment; null when it is over or there is none |
| `items[].stopsAt` | string or null | yes |   | It stops by itself then |
| `items[].startsAt` | string or null | yes |   | It starts then: nothing is given or taken before |
| `items[].left` | object or null | yes |   | Payments left on the contract, and how many it had |
| `items[].left.payments` | number | yes |   |   |
| `items[].left.of` | number or null | yes |   |   |
| `items[].options` | array of object | yes |   | The ways to leave now; none when it is over or leaving already |
| `items[].options[].how` | `"notice"`, `"contract"` | yes |   |   |
| `items[].options[].lastDay` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The last day, in the business's calendar |
| `items[].options[].endsAt` | string | yes |   |   |
| `items[].options[].payments` | array of object | yes |   |   |
| `items[].options[].payments[].at` | string | yes |   | When it is taken |
| `items[].options[].payments[].amount` | number | yes |   |   |
| `items[].options[].payments[].part` | boolean | yes |   | Only a part of a period: the days up to the last one |
| `items[].options[].fee` | number | yes |   |   |
| `items[].options[].total` | number | yes |   | Everything still to pay, `charges` with it |
| `items[].options[].needsStaff` | boolean | yes |   | Sent to staff as a request |
| `items[].options[].bookings` | array of object |   |   | Bookings after the last day, which are cancelled. Only when one id is asked |
| `items[].options[].bookings[].title` | string | yes |   |   |
| `items[].options[].bookings[].startsAt` | string | yes |   |   |
| `items[].charges` | array of object | yes |   | Amounts already waiting for the next payment |
| `items[].charges[].title` | string | yes |   |   |
| `items[].charges[].amount` | number | yes |   |   |
| `items[].endsPause` | boolean | yes |   | It is paused: leaving ends the pause, and payments start again |
| `items[].leaving` | object or null | yes |   | Leaving, or waiting for staff's answer |
| `items[].leaving.id` | string | yes |   |   |
| `items[].leaving.state` | `"asked"`, `"leaving"` | yes |   |   |
| `items[].leaving.how` | `"notice"`, `"contract"`, `"date"`, `"stops"` | yes |   |   |
| `items[].leaving.askedAt` | string | yes |   |   |
| `items[].leaving.lastDay` | string or null | yes |   |   |
| `items[].leaving.fee` | number | yes |   |   |
| `items[].leaving.freeReason` | string or null | yes |   | As why |
| `items[].leaving.payments` | array of object | yes |   |   |
| `items[].leaving.payments[].at` | string | yes |   | When it is taken |
| `items[].leaving.payments[].amount` | number | yes |   |   |
| `items[].leaving.payments[].part` | boolean | yes |   | Only a part of a period: the days up to the last one |
| `items[].leaving.stayingCosts` | number | yes |   | Taken at once on staying: the rest of a last period already cut short |
| `items[].leaving.why` | string or null | yes |   | Null for staff without subscriptions:manage, whatever was said |
| `items[].leaving.proof` | string or null | yes |   | As why. The private file; open it with photo.open |
| `items[].leaving.asked` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | Whether the payment provider has the last day: sent; pending: it waits for approval; refused, or unknown (no clear answer): the host asks again every hour; null: not asked yet |
| `items[].answered` | object or null | yes |   | The last request staff said no to, while nothing has been asked since |
| `items[].answered.at` | string | yes |   |   |
| `items[].answered.answer` | string or null | yes |   |   |

## subscription.leavingAnswer

Say yes or no to somebody who asked to leave (subscription.leavingRequests). Yes: it ends after the notice, counted from the day they asked, or on a day you choose (`endsOn`), with no leaving fee. No: their subscription carries on, and they read your `answer`. They are emailed either way. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The request (sbl_…) |
| `allow` | boolean | yes |   |   |
| `endsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The last day, in the business's calendar |
| `answer` | string |   | min length 1, max length 500 | What they are told |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"leaving"`, `"declined"` | yes |   |   |
| `lastDay` | string or null | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | Whether the payment provider has the last day: sent; pending: it waits for approval; refused, or unknown (no clear answer): the host asks again every hour; null: not asked yet |

## subscription.leavingRequests

The people waiting for an answer about leaving: the plan, the reason they gave and its proof, what leaving would have cost, and their last day if you say yes. Read-only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   | The request, for subscription.leavingAnswer |
| `items[].subscriptionId` | string | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].personName` | string or null | yes |   |   |
| `items[].planTitle` | string | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].askedAt` | string | yes |   |   |
| `items[].freeReason` | string or null | yes |   |   |
| `items[].why` | string or null | yes |   |   |
| `items[].proof` | string or null | yes |   | The private file; open it with photo.open |
| `items[].lastDay` | string or null | yes |   | If you say yes |
| `items[].fee` | number | yes |   | What leaving would cost without a reason |

## subscription.leavingSweep

The host's step for people who are leaving: asks the payment provider again for a last day it has not shown, puts a leaving fee on the last payment, ends plans that stop with their contract, and tells people their contract is about to end. Bounded; nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asked` | number | yes |   |   |
| `fees` | number | yes |   |   |
| `told` | number | yes |   |   |

## subscription.list

A page of subscriptions, newest first unless sorted otherwise. Filter on state, planObject, planId, payerPersonId, holderPersonId, cancelAtPeriodEnd, currentPeriodEnd, failingSince, changeKind, changeState, pauseUntil. Each shows its plan change or pause (`change`). A signed-in customer sees the ones they pay for only. Pass nextCursor back as cursor for the next page. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filter` | any |   |   |   |
| `sort` | object |   |   |   |
| `sort.field` | string | yes | min length 1, max length 64 |   |
| `sort.direction` | `"asc"`, `"desc"` |   | default `"asc"` |   |
| `cursor` | string |   | max length 1000 |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].state` | `"incomplete"`, `"expired"`, `"trialing"`, `"active"`, `"past_due"`, `"unpaid"`, `"paused"`, `"ended"` | yes |   |   |
| `items[].planObject` | string | yes |   |   |
| `items[].planId` | string | yes |   |   |
| `items[].planTitle` | string | yes |   |   |
| `items[].amount` | number | yes |   | The price of one period, in the currency's minor unit, tax included |
| `items[].currency` | string | yes |   |   |
| `items[].interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `items[].intervalCount` | number | yes |   | Paid every this many of `interval` (2 with week: 2 weeks) |
| `items[].priceId` | string or null | yes |   | The plan's price it was agreed at, when it has several |
| `items[].committedUntil` | string or null | yes |   | The contract's last moment; null with no contract |
| `items[].movesAt` | string or null | yes |   | When its price moves to `movesTo`, as agreed at joining; null: it does not |
| `items[].movesTo` | object or null | yes |   | The price it moves to at `movesAt` |
| `items[].movesTo.amount` | number | yes |   |   |
| `items[].movesTo.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `items[].movesTo.intervalCount` | number | yes |   |   |
| `items[].taxed` | boolean | yes |   |   |
| `items[].trialEnd` | string or null | yes |   |   |
| `items[].currentPeriodStart` | string or null | yes |   |   |
| `items[].currentPeriodEnd` | string or null | yes |   | When the current paid period (or trial) ends: the next charge |
| `items[].cancelAtPeriodEnd` | boolean | yes |   | Set to end when the current period ends |
| `items[].cancelAt` | string or null | yes |   | A date it is set to end on at the provider (its dashboard), or null |
| `items[].canceledAt` | string or null | yes |   |   |
| `items[].endedAt` | string or null | yes |   |   |
| `items[].actionUrl` | string or null | yes |   | The provider's page to confirm a renewal on, while one waits |
| `items[].createdAt` | string | yes |   |   |
| `items[].holderPersonId` | string or null | yes |   |   |
| `items[].payerPersonId` | string or null |   |   |   |
| `items[].email` | string or null |   |   |   |
| `items[].endReason` | string or null |   |   |   |
| `items[].failingSince` | string or null |   |   |   |
| `items[].change` | object or null |   |   | A plan change or a pause asked for and not yet over, or the pause it is in |
| `items[].change.id` | string | yes |   |   |
| `items[].change.kind` | `"upgrade"`, `"downgrade"`, `"pause"`, `"move"` | yes |   | move: the price agreed at joining to follow a short one, asked for by the host |
| `items[].change.state` | `"requested"`, `"waiting"`, `"applied"`, `"lapsed"`, `"withdrawn"` | yes |   | requested: asked of the provider (an upgrade waits for its charge to be paid); waiting: a downgrade from the next period, or a pause not yet started; applied: the pause it is in; lapsed: an upgrade whose charge was never paid |
| `items[].change.toPlanId` | string or null | yes |   |   |
| `items[].change.toPlanTitle` | string or null | yes |   |   |
| `items[].change.toAmount` | number or null | yes |   |   |
| `items[].change.toInterval` | `"week"`, `"month"`, `"year"` or null | yes |   |   |
| `items[].change.toIntervalCount` | number or null | yes |   |   |
| `items[].change.pauseFrom` | string or null | yes |   |   |
| `items[].change.pauseUntil` | string or null | yes |   | When a pause ends and the provider charges again |
| `items[].change.effectiveAt` | string or null | yes |   | When a downgrade takes effect (its period's end) |
| `items[].change.requestedAt` | string | yes |   |   |
| `items[].change.callOutcome` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of asking the provider: unknown means it may or may not have reached it, and the provider's next event decides; staff can withdraw it |
| `items[].change.actionUrl` | string or null | yes |   | The provider's page to confirm an upgrade's charge, while it waits |
| `items[].change.endOutcome` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of ending a pause early: refused or unknown, ask again |
| `nextCursor` | string or null | yes |   |   |

## subscription.moveSweep

The host's minute step for prices that move by themselves: asks the payment provider for the last days of a short price and then for the price agreed to follow it, as each day comes. Bounded; nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asked` | number | yes |   |   |

## subscription.offer.export

The continuation offers report as a CSV file (every offer, or those of one status): email, name, the old platform's reference, paid up to, status, when it was taken, when the new subscription starts charging, and the subscription. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"open"`, `"taken"`, `"expired"`, `"withdrawn"` |   |   |   |
| `planObject` | string |   | min length 1, max length 80 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filename` | string | yes |   |   |
| `csv` | string | yes |   |   |
| `rowCount` | number | yes |   |   |

## subscription.offer.import

Import up to 50 continuation offers for one plan: people subscribed on another platform, each an email address and the date they have paid up to there. Each person signs in as that address and subscribes again, free until the date, then charged; never a trial on top. Addresses are matched to the one live person who has them (import the people first; none is created). The address is the key: a re-run changes nothing, a changed date updates an offer not yet taken, and an offer taken or withdrawn since is a conflict, kept. A date is the start of that day in the organisation's time zone. dryRun checks everything and says what would happen, writing nothing. invite also invites each address to sign in (customer.invite; needs users:manage). A person's door: cos subscriptions offers import runs it.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plan` | object | yes |   |   |
| `plan.object` | string | yes | min length 1, max length 80 | The plan's object (one sold every period) |
| `plan.id` | string | yes | min length 1, max length 64 | The plan |
| `rows` | array of object | yes | at least 1, at most 50 |   |
| `rows[].email` | string | yes | max length 320 |   |
| `rows[].freeUntil` | string | yes | max length 40 | The date they have paid up to (YYYY-MM-DD), or a moment with its offset |
| `rows[].reference` | string |   | max length 200 | The other platform's reference for the old subscription |
| `dryRun` | boolean |   | default `false` |   |
| `invite` | boolean |   | default `false` | Invite each matched address to sign in as a customer (needs users:manage) |
| `reissue` | boolean |   | default `false` | Give an address whose offer staff withdrew a fresh offer (the withdrawn one stays as it was). Without it, such a row is a conflict. |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `results` | array of object | yes |   |   |
| `results[].email` | string | yes |   |   |
| `results[].outcome` | `"created"`, `"updated"`, `"unchanged"`, `"unmatched"`, `"several_people"`, `"invalid"`, `"conflict"` | yes |   |   |
| `results[].offerId` | string or null | yes |   |   |
| `results[].personId` | string or null | yes |   |   |
| `results[].freeUntil` | string or null | yes |   |   |
| `results[].note` | string or null | yes |   |   |
| `results[].signIn` | `"invited"`, `"invited_before"`, `"has_account"`, `"invite_refused"` or null | yes |   |   |

## subscription.offer.list

The continuation offers report, by address: who has taken their offer (with the date their new subscription starts charging), so the company ends exactly those old subscriptions on the other platform at their period's end, and who has not, to chase before their date. Filter by status (taken, open, expired, withdrawn) and plan object. counts gives every status's total. Pass nextCursor back as cursor for the next page. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"open"`, `"taken"`, `"expired"`, `"withdrawn"` |   |   |   |
| `planObject` | string |   | min length 1, max length 80 |   |
| `cursor` | string |   | max length 1000 |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].email` | string | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].personName` | string or null | yes |   |   |
| `items[].planObject` | string | yes |   |   |
| `items[].planId` | string | yes |   |   |
| `items[].reference` | string or null | yes |   |   |
| `items[].freeUntil` | string | yes |   | The date they paid up to elsewhere: free until then |
| `items[].status` | `"open"`, `"taken"`, `"expired"`, `"withdrawn"` | yes |   | taken (end their old subscription), open (not yet: chase them before the date), expired (the date passed untaken), withdrawn |
| `items[].page` | `"open"`, `"completing"`, `"unconfirmed"` or null | yes |   | A checkout from it, as the provider says now: open, completing (completed; being confirmed) or unconfirmed (the provider could not be asked); null: none |
| `items[].takenAt` | string or null | yes |   |   |
| `items[].subscriptionId` | string or null | yes |   |   |
| `items[].subscriptionState` | string or null | yes |   |   |
| `items[].chargesFrom` | string or null | yes |   | When the new subscription starts charging (taken offers only) |
| `items[].chargedFromStart` | boolean | yes |   | Taken with under 48 hours left, so charged at once with no free time |
| `items[].subscribedWithout` | object or null | yes |   | Not taken, but subscribed to the plan another way (charged, no free time) |
| `items[].subscribedWithout.id` | string | yes |   |   |
| `items[].subscribedWithout.state` | string | yes |   |   |
| `items[].subscribedWithout.createdAt` | string | yes |   |   |
| `items[].withdrawnAt` | string or null | yes |   |   |
| `items[].withdrawReason` | string or null | yes |   |   |
| `items[].reissuedAs` | string or null | yes |   | A withdrawn offer reissued: the fresh offer |
| `items[].createdAt` | string | yes |   |   |
| `nextCursor` | string or null | yes |   |   |
| `counts` | object | yes |   |   |
| `counts.open` | number | yes |   |   |
| `counts.taken` | number | yes |   |   |
| `counts.expired` | number | yes |   |   |
| `counts.withdrawn` | number | yes |   |   |

## subscription.offer.mine

The signed-in customer's own continuation offers they can still take: a plan, free until the date they have paid up to on another platform, then charged. Take one with subscription.start { offerId }. chargedNow: under 48 hours are left, so taking it now is charged at once. askUs: its plan is no longer on sale and there is no single other to follow to; the customer asks the business. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `offers` | array of object | yes |   |   |
| `offers[].id` | string | yes |   |   |
| `offers[].planObject` | string | yes |   |   |
| `offers[].planId` | string | yes |   |   |
| `offers[].freeUntil` | string | yes |   |   |
| `offers[].chargedNow` | boolean | yes |   |   |
| `offers[].askUs` | boolean | yes |   | No plan on sale to take it on: ask the company (it has been told) |

## subscription.offer.withdraw

Withdraw a continuation offer that has not been taken, with a reason: it can no longer be taken. A checkout already open from it can still be completed at the provider; staff are told if it is. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Offer id (sof_…) |
| `reason` | string | yes | min length 1, max length 500 | Why |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `pageOpen` | boolean | yes |   | A checkout from it was open and may still be completed |

## subscription.pause

Pause a subscription for a set time (a membership, for travel or an injury), by its rules (subscription.pausing says them, and what it comes to): from `startsOn` (today when left out) until `backOn`. While it is paused the payment provider charges nothing of the price, and what the subscription gives stops (no classes, no access); on the day they are back the provider charges a new period, less the unused time of the one it was paused in. A fee, when the rules have one, goes on that payment, or at each usual payment date in a longer pause. Bookings inside it are cancelled. A signed-in customer pauses their own, where its rules let them; staff any, with subscriptions:manage, and may give a special reason, no set end for one that allows it, no fee, an exact moment, or go past a rule (`anyway`). Asked of the payment provider: the subscription shows it paused once the provider confirms. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `from`, `until`, `reason`, `special`, `noEnd`, `free`, `anyway` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day it starts; left out: now |
| `backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day they are back, and charged again |
| `seen` | object |   |   | What the person was shown before confirming (minor units). Refused, `figures_changed`, when it is no longer what it comes to |
| `seen.backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `seen.fee` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `seen.nextPayment` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `from` | string |   | max length 40 | Instead of startsOn, an exact moment later than now (ISO 8601) |
| `until` | string |   | min length 1, max length 40 | Instead of backOn, an exact moment |
| `reason` | string |   | min length 1, max length 500, default `"They paused it themselves"` | Why |
| `special` | string |   | min length 1, max length 64 | One of the special reasons (its id) |
| `noEnd` | boolean |   |   | No set end, for a special reason that has none |
| `free` | boolean |   |   | No fee |
| `anyway` | object |   |   | Pause although the plan's rules say no: too long, too often, too soon, without enough notice, or while money is owed. Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"no_pause"`, `"pause_special"`, `"pause_owes"`, `"pause_first"`, `"pause_notice"`, `"pause_day"`, `"pause_length"`, `"pause_times"`, `"pause_limit"` | yes | at least 1, at most 9 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string | yes | min length 1, max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `changeId` | string | yes |   |   |
| `from` | string or null | yes |   |   |
| `until` | string | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"` | yes |   | Whether the payment provider was asked: sent; pending: it waits for approval; unknown: it may or may not have been (its next event decides) |
| `requested` | `true` | yes |   |   |

## subscription.pauseAnswer

Say yes or no to somebody who asked to pause (subscription.pauseAsks). Yes: it is paused for the days they asked for, or the ones you choose. No: it carries on, and they read your `answer`. They are emailed either way. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The ask (sbk_…) |
| `allow` | boolean | yes |   |   |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `noEnd` | boolean |   |   | No set end, for a special reason that has none |
| `free` | boolean |   |   | No fee |
| `answer` | string |   | min length 1, max length 500 | What they are told |
| `anyway` | object |   |   | Pause although the plan's rules say no: too long, too often, too soon, without enough notice, or while money is owed. Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"no_pause"`, `"pause_special"`, `"pause_owes"`, `"pause_first"`, `"pause_notice"`, `"pause_day"`, `"pause_length"`, `"pause_times"`, `"pause_limit"` | yes | at least 1, at most 9 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string | yes | min length 1, max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"agreed"`, `"declined"` | yes |   |   |
| `startsOn` | string or null | yes |   |   |
| `backOn` | string or null | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"` or null | yes |   |   |

## subscription.pauseAsk

Ask staff to pause your own subscription: for one of the business's special reasons (subscription.pausing lists them; some need a photo of the proof), or on a plan where staff agree to every pause. It carries on until they answer. `takeBack` withdraws what you asked.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `special` | string |   | min length 1, max length 64 | The special reason's id |
| `why` | string |   | min length 1, max length 500 | Anything they should know |
| `proof` | string |   | min length 1, max length 64 | A private photo you added |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day you'd like it to start; left out: today |
| `backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day you'd like to be back |
| `takeBack` | boolean |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `askId` | string | yes |   |   |
| `state` | `"asked"`, `"withdrawn"` | yes |   |   |

## subscription.pauseAsks

The people waiting for an answer about pausing: the plan, the special reason they gave and its proof, and the days they would like. Read-only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   | The ask, for subscription.pauseAnswer |
| `items[].subscriptionId` | string | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].personName` | string or null | yes |   |   |
| `items[].planTitle` | string | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].askedAt` | string | yes |   |   |
| `items[].special` | string or null | yes |   |   |
| `items[].why` | string or null | yes |   |   |
| `items[].proof` | string or null | yes |   | The private file; open it with photo.open |
| `items[].startsOn` | string or null | yes |   |   |
| `items[].backOn` | string or null | yes |   |   |
| `items[].longer` | boolean | yes |   | It is paused already, and they ask for longer |

## subscription.pauseRelease

The host's follow-up for a pause the payment provider has: cancels the next bookings inside it that the subscription pays for, as the business's, until none is left. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The pause (its changeId) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `released` | number | yes |   |   |
| `left` | boolean | yes |   |   |

## subscription.pauseSweep

The host's step for subscriptions that are paused: charges what a pause has cost at each usual payment date, puts the rest on the payment that starts it again, and keeps a pause with no set end going at the payment provider. Bounded; nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `fees` | number | yes |   |   |
| `charged` | number | yes |   |   |
| `renewed` | number | yes |   |   |

## subscription.pauseUntil

Give the pause a subscription is in another end: longer, or shorter and still ahead (to end it today, subscription.unpause). It is judged by the same rules as one pause of its whole length, and nothing is charged for it now. Bookings inside the longer pause are cancelled. A signed-in customer changes their own, but for a pause staff gave for a special reason; staff any, with subscriptions:manage, past a rule with `anyway`. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `until`, `noEnd`, `anyway` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day they are back |
| `seen` | object |   |   | What the person was shown before confirming (minor units). Refused, `figures_changed`, when it is no longer what it comes to |
| `seen.backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `seen.fee` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `seen.nextPayment` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `until` | string |   | min length 1, max length 40 | Instead of backOn, an exact moment |
| `noEnd` | boolean |   |   | No set end, for a special reason that has none |
| `anyway` | object |   |   | Pause although the plan's rules say no: too long, too often, too soon, without enough notice, or while money is owed. Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"no_pause"`, `"pause_special"`, `"pause_owes"`, `"pause_first"`, `"pause_notice"`, `"pause_day"`, `"pause_length"`, `"pause_times"`, `"pause_limit"` | yes | at least 1, at most 9 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string | yes | min length 1, max length 300 | Why, in your words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `changeId` | string | yes |   |   |
| `backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"` | yes |   | Whether the payment provider was asked: sent; pending: it waits for approval; unknown: it may or may not have been (its next event decides) |
| `requested` | `true` | yes |   |   |

## subscription.pausing

What pausing a subscription takes, before anybody asks: whether it can be paused, the rule that stops it and the day that lifts, every length allowed from a day with its fee, the day they are back, the next payment, what is left of the yearly limit, the contract's new end and the bookings that would be cancelled; and for one that is paused, what coming back now or later comes to. A signed-in customer reads their own. The special reason, why and the proof are for the person and staff with subscriptions:manage. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |
| Staff-only input | `special`, `free` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes | at least 1, at most 20 |   |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day it would start; left out: the soonest allowed |
| `backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | A day to be back, whatever the rules allow: answered in chosen. While paused, a new end |
| `special` | string |   | min length 1, max length 64 | Judged for this special reason |
| `free` | boolean |   |   | Worked out with no fee |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].terms` | object or null | yes |   | The rules they agreed to when they joined; null: a plan nobody pauses |
| `items[].terms.who` | `"members"`, `"ask"`, `"special"`, `"staff"` | yes |   |   |
| `items[].terms.allowed` | boolean | yes |   | False: its price has no pausing |
| `items[].terms.unit` | `"weeks"`, `"months"`, `"days"` | yes |   |   |
| `items[].terms.min` | number | yes |   |   |
| `items[].terms.max` | number | yes |   |   |
| `items[].terms.step` | number or null | yes |   |   |
| `items[].terms.most` | object or null | yes |   |   |
| `items[].terms.most.in` | `"year"`, `"rolling"` | yes |   |   |
| `items[].terms.most.length` | number or null | yes |   |   |
| `items[].terms.most.times` | number or null | yes |   |   |
| `items[].terms.noticeDays` | number | yes |   |   |
| `items[].terms.fee` | object or null | yes |   |   |
| `items[].terms.fee.how` | `"free"`, `"once"`, `"week"`, `"month"`, `"share"` | yes |   |   |
| `items[].terms.fee.amount` | number |   |   | Minor units |
| `items[].terms.fee.percent` | number |   |   | Of the price |
| `items[].terms.fee.unit` | `"weeks"`, `"months"` |   |   |   |
| `items[].terms.starts` | `"any"`, `"payment"` | yes |   |   |
| `items[].terms.notFirst` | object or null | yes |   |   |
| `items[].terms.notFirst.unit` | `"weeks"`, `"months"`, `"contract"` | yes |   |   |
| `items[].terms.notFirst.count` | number |   |   |   |
| `items[].terms.adds` | boolean | yes |   |   |
| `items[].can` | boolean | yes |   | Whether the caller can pause it now, on `startsOn` |
| `items[].refusal` | object or null | yes |   | What stops them, and when it lifts |
| `items[].refusal.rule` | `"no_pause"`, `"pause_special"`, `"pause_owes"`, `"pause_first"`, `"pause_notice"`, `"pause_day"`, `"pause_length"`, `"pause_times"`, `"pause_limit"`, `"pause_staff"`, `"pause_not_started"`, `"ending"`, `"change_open"`, `"paused_already"`, `"suspended"`, `"over"` | yes |   |   |
| `items[].refusal.message` | string | yes |   | The rule, said to the person |
| `items[].refusal.liftsOn` | string or null | yes |   | The first day the same pause could start |
| `items[].refusal.owed` | object or null | yes |   |   |
| `items[].refusal.owed.amount` | number | yes |   |   |
| `items[].refusal.owed.currency` | string | yes |   |   |
| `items[].reasons` | array of object | yes |   | The special reasons, given by staff |
| `items[].reasons[].id` | string | yes |   |   |
| `items[].reasons[].name` | string | yes |   |   |
| `items[].reasons[].longest` | object or null | yes |   |   |
| `items[].reasons[].longest.unit` | `"weeks"`, `"months"` | yes |   |   |
| `items[].reasons[].longest.count` | number | yes |   |   |
| `items[].reasons[].free` | boolean | yes |   |   |
| `items[].reasons[].proof` | boolean | yes |   | A photo of the proof is needed to ask |
| `items[].canAsk` | boolean | yes |   | Whether the person can ask staff: subscription.pauseAsk |
| `items[].soonest` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The first day a pause may start |
| `items[].soonestWhy` | string or null | yes |   | The rule that makes it later than today, in words |
| `items[].latest` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The last day one may be planned for |
| `items[].paymentDays` | array of string | yes |   | Days a payment is taken: where the rules are payment days only |
| `items[].startsOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The day the lengths below start |
| `items[].lengths` | array of object | yes |   | Every length allowed from that day, shortest first |
| `items[].lengths[].backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].lengths[].until` | string | yes |   |   |
| `items[].lengths[].length` | number | yes |   | In the rules' unit: 1.43 for 10 days counted in weeks |
| `items[].lengths[].fee` | number | yes |   | All of its fee, minor units; part weeks count as whole ones |
| `items[].lengths[].feeAt` | array of object | yes |   | What of the fee is taken at usual payment dates inside it, on the card on file |
| `items[].lengths[].feeAt[].at` | string | yes |   |   |
| `items[].lengths[].feeAt[].amount` | number | yes |   |   |
| `items[].lengths[].nextPayment` | object | yes |   | The payment that starts them again: the price less what was paid for and not used, with the rest of the fee |
| `items[].lengths[].nextPayment.at` | string | yes |   |   |
| `items[].lengths[].nextPayment.amount` | number | yes |   |   |
| `items[].lengths[].nextPayment.fee` | number | yes |   |   |
| `items[].lengths[].contractEndsOn` | string or null | yes |   | The contract's end with it added; null: not moved |
| `items[].lengths[].left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].lengths[].left.length` | number or null | yes |   |   |
| `items[].lengths[].left.times` | number or null | yes |   |   |
| `items[].lengths[].count` | number or null | yes |   | Whole weeks, months or days; null: a part of one |
| `items[].chosen` | object or null | yes |   | What `backOn` comes to, whether the rules allow it or not |
| `items[].chosen.backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].chosen.until` | string | yes |   |   |
| `items[].chosen.length` | number | yes |   | In the rules' unit: 1.43 for 10 days counted in weeks |
| `items[].chosen.fee` | number | yes |   | All of its fee, minor units; part weeks count as whole ones |
| `items[].chosen.feeAt` | array of object | yes |   | What of the fee is taken at usual payment dates inside it, on the card on file |
| `items[].chosen.feeAt[].at` | string | yes |   |   |
| `items[].chosen.feeAt[].amount` | number | yes |   |   |
| `items[].chosen.nextPayment` | object | yes |   | The payment that starts them again: the price less what was paid for and not used, with the rest of the fee |
| `items[].chosen.nextPayment.at` | string | yes |   |   |
| `items[].chosen.nextPayment.amount` | number | yes |   |   |
| `items[].chosen.nextPayment.fee` | number | yes |   |   |
| `items[].chosen.contractEndsOn` | string or null | yes |   | The contract's end with it added; null: not moved |
| `items[].chosen.left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].chosen.left.length` | number or null | yes |   |   |
| `items[].chosen.left.times` | number or null | yes |   |   |
| `items[].chosen.refusals` | array of object | yes |   | Every rule these days break |
| `items[].chosen.refusals[].rule` | `"no_pause"`, `"pause_special"`, `"pause_owes"`, `"pause_first"`, `"pause_notice"`, `"pause_day"`, `"pause_length"`, `"pause_times"`, `"pause_limit"`, `"pause_staff"`, `"pause_not_started"`, `"ending"`, `"change_open"`, `"paused_already"`, `"suspended"`, `"over"` | yes |   |   |
| `items[].chosen.refusals[].message` | string | yes |   | The rule, said to the person |
| `items[].chosen.refusals[].liftsOn` | string or null | yes |   | The first day the same pause could start |
| `items[].chosen.refusals[].owed` | object or null | yes |   |   |
| `items[].chosen.refusals[].owed.amount` | number | yes |   |   |
| `items[].chosen.refusals[].owed.currency` | string | yes |   |   |
| `items[].left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].left.length` | number or null | yes |   |   |
| `items[].left.times` | number or null | yes |   |   |
| `items[].bookings` | array of object | yes |   | Bookings up to the end of the longest: those before the day they are back are cancelled. While paused, those after it. Only when one id is asked |
| `items[].bookings[].title` | string | yes |   |   |
| `items[].bookings[].startsAt` | string | yes |   |   |
| `items[].pause` | object or null | yes |   |   |
| `items[].pause.changeId` | string | yes |   |   |
| `items[].pause.state` | `"planned"`, `"paused"` | yes |   |   |
| `items[].pause.startsOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].pause.suspended` | boolean | yes |   | A suspension keeps it paused: nobody ends it or moves its end until that is over |
| `items[].pause.backOn` | string or null | yes |   | Null: no set end, or the suspension's |
| `items[].pause.special` | string or null | yes |   | The special reason, for the person and staff with subscriptions:manage |
| `items[].pause.pastRules` | object or null | yes |   | What staff went past for it, and why |
| `items[].pause.pastRules.rules` | array of string | yes |   |   |
| `items[].pause.pastRules.reason` | string | yes |   |   |
| `items[].pause.asked` | `"sent"`, `"pending"`, `"unknown"`, `"refused"` or null | yes |   | What came of the last thing asked of the payment provider about it |
| `items[].pause.atEnd` | object or null | yes |   | What it comes to on the day they are back, while paused |
| `items[].pause.atEnd.backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].pause.atEnd.until` | string | yes |   |   |
| `items[].pause.atEnd.length` | number | yes |   | In the rules' unit: 1.43 for 10 days counted in weeks |
| `items[].pause.atEnd.fee` | number | yes |   | All of its fee, minor units; part weeks count as whole ones |
| `items[].pause.atEnd.feeAt` | array of object | yes |   | What of the fee is taken at usual payment dates inside it, on the card on file |
| `items[].pause.atEnd.feeAt[].at` | string | yes |   |   |
| `items[].pause.atEnd.feeAt[].amount` | number | yes |   |   |
| `items[].pause.atEnd.nextPayment` | object | yes |   | The payment that starts them again: the price less what was paid for and not used, with the rest of the fee |
| `items[].pause.atEnd.nextPayment.at` | string | yes |   |   |
| `items[].pause.atEnd.nextPayment.amount` | number | yes |   |   |
| `items[].pause.atEnd.nextPayment.fee` | number | yes |   |   |
| `items[].pause.atEnd.contractEndsOn` | string or null | yes |   | The contract's end with it added; null: not moved |
| `items[].pause.atEnd.left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].pause.atEnd.left.length` | number or null | yes |   |   |
| `items[].pause.atEnd.left.times` | number or null | yes |   |   |
| `items[].pause.endNow` | object or null | yes |   | Coming back today, before anybody confirms it |
| `items[].pause.endNow.backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].pause.endNow.until` | string | yes |   |   |
| `items[].pause.endNow.length` | number | yes |   | In the rules' unit: 1.43 for 10 days counted in weeks |
| `items[].pause.endNow.fee` | number | yes |   | All of its fee, minor units; part weeks count as whole ones |
| `items[].pause.endNow.feeAt` | array of object | yes |   | What of the fee is taken at usual payment dates inside it, on the card on file |
| `items[].pause.endNow.feeAt[].at` | string | yes |   |   |
| `items[].pause.endNow.feeAt[].amount` | number | yes |   |   |
| `items[].pause.endNow.nextPayment` | object | yes |   | The payment that starts them again: the price less what was paid for and not used, with the rest of the fee |
| `items[].pause.endNow.nextPayment.at` | string | yes |   |   |
| `items[].pause.endNow.nextPayment.amount` | number | yes |   |   |
| `items[].pause.endNow.nextPayment.fee` | number | yes |   |   |
| `items[].pause.endNow.contractEndsOn` | string or null | yes |   | The contract's end with it added; null: not moved |
| `items[].pause.endNow.left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].pause.endNow.left.length` | number or null | yes |   |   |
| `items[].pause.endNow.left.times` | number or null | yes |   |   |
| `items[].pause.canEnd` | boolean | yes |   | Whether the caller may end it, or take it back |
| `items[].pause.longer` | array of object | yes |   | Every later end the rules allow |
| `items[].pause.longer[].backOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `items[].pause.longer[].until` | string | yes |   |   |
| `items[].pause.longer[].length` | number | yes |   | In the rules' unit: 1.43 for 10 days counted in weeks |
| `items[].pause.longer[].fee` | number | yes |   | All of its fee, minor units; part weeks count as whole ones |
| `items[].pause.longer[].feeAt` | array of object | yes |   | What of the fee is taken at usual payment dates inside it, on the card on file |
| `items[].pause.longer[].feeAt[].at` | string | yes |   |   |
| `items[].pause.longer[].feeAt[].amount` | number | yes |   |   |
| `items[].pause.longer[].nextPayment` | object | yes |   | The payment that starts them again: the price less what was paid for and not used, with the rest of the fee |
| `items[].pause.longer[].nextPayment.at` | string | yes |   |   |
| `items[].pause.longer[].nextPayment.amount` | number | yes |   |   |
| `items[].pause.longer[].nextPayment.fee` | number | yes |   |   |
| `items[].pause.longer[].contractEndsOn` | string or null | yes |   | The contract's end with it added; null: not moved |
| `items[].pause.longer[].left` | object or null | yes |   | Whole weeks or months, and pauses, left of the most allowed; null: there is no limit |
| `items[].pause.longer[].left.length` | number or null | yes |   |   |
| `items[].pause.longer[].left.times` | number or null | yes |   |   |
| `items[].pause.longer[].count` | number or null | yes |   | Whole weeks, months or days; null: a part of one |
| `items[].ask` | object or null | yes |   | Waiting for staff's answer |
| `items[].ask.id` | string | yes |   |   |
| `items[].ask.askedAt` | string | yes |   |   |
| `items[].ask.special` | string or null | yes |   |   |
| `items[].ask.why` | string or null | yes |   |   |
| `items[].ask.proof` | string or null | yes |   | The private file; open it with photo.open |
| `items[].ask.startsOn` | string or null | yes |   |   |
| `items[].ask.backOn` | string or null | yes |   |   |
| `items[].answered` | object or null | yes |   | The last ask staff said no to, while nothing has been asked since |
| `items[].answered.at` | string | yes |   |   |
| `items[].answered.answer` | string or null | yes |   |   |

## subscription.payments

One subscription's payments, newest first: each paid period with when the host recorded it paid, what was paid and what of it was refunded since, in minor units. While a payment is failing (past due), `failing` says since when, the period's price that is owed and when what the subscription gives stops if it stays unpaid; null otherwise. The provider retries on its own schedule: its next try and the card are not the host's. A signed-in customer asks about a subscription they pay for only; another's is not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `limit` | integer |   | ≥ 1, ≤ 50, default `12` | How many, newest first |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `payments` | array of object | yes |   |   |
| `payments[].orderId` | string | yes |   | The order written for the paid period |
| `payments[].paidAt` | string | yes |   |   |
| `payments[].amount` | number | yes |   | What was paid, in the currency's minor unit |
| `payments[].refunded` | number | yes |   | What of it was refunded since, in minor units |
| `payments[].currency` | string | yes |   |   |
| `payments[].periodStart` | string or null | yes |   |   |
| `payments[].periodEnd` | string or null | yes |   |   |
| `failing` | object or null | yes |   |   |
| `failing.since` | string | yes |   | When the payment first failed |
| `failing.accessUntil` | string | yes |   | When what the subscription gives stops if it is still unpaid |
| `failing.amount` | number | yes |   | One period's price, in the currency's minor unit |
| `failing.currency` | string | yes |   |   |

## subscription.portal

Open the payment provider's customer portal for the signed-in customer: the card they pay with, their billing details and past invoices. Cancelling and plan changes are not there (subscription.cancel). The address is short-lived and opens in its own page, never a frame.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `returnUrl` | string | yes | min length 1, max length 2000 | Where the portal's back link goes |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   |   |

## subscription.quote

What a plan costs at one of its prices, before anyone pays: what is taken today, every payment after it in order (the days before a shared payment day, the price, the last days of a short price, the price it moves to), the contract's last day, and, for a plan paid once upfront (`once`), when it ends. The same answer subscription.start keeps to. A signed-in customer's own trial is counted; a guest has none. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plan` | object | yes |   |   |
| `plan.object` | string | yes | min length 1, max length 80 | The plan's object |
| `plan.id` | string | yes | min length 1, max length 64 | The plan |
| `priceId` | string |   | min length 1, max length 64 | Which of the plan's prices; needed when it has several |
| `location` | string |   | min length 1, max length 64 | The home location to price it at; left out, the caller's own, else the main one |
| `once` | boolean |   | default `false` | The price is one paid once, upfront |
| `code` | string |   | min length 1, max length 64 | A promo code to try |
| `personId` | string |   | min length 1, max length 64 | Who would hold it, whose offers and trial are counted: for staff, anyone; for a signed-in customer, a child on their account. Someone already on such a plan pays no joining fee. |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Start on a later day than today, within the days the business allows (`startChoice` of the quote): joining fees are taken now, and the first payment on that day |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `planId` | string | yes |   |   |
| `planTitle` | string | yes |   |   |
| `priceId` | string or null | yes |   |   |
| `currency` | string | yes |   |   |
| `amount` | number | yes |   | One payment, in minor units, tax included |
| `every` | object or null | yes |   | How often it is paid; null: once |
| `every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `every.count` | number | yes |   |   |
| `today` | number | yes |   | Taken today, joining fees with it, in minor units |
| `fees` | array of object | yes |   | Joining fees inside `today`, charged once and never again while the person stays |
| `fees[].id` | string | yes |   | The fee's record |
| `fees[].name` | string | yes |   |   |
| `fees[].amount` | number | yes |   | In minor units, tax included |
| `trialDays` | number or null | yes |   |   |
| `freeUntil` | string or null | yes |   | Free until then: nothing is taken today |
| `payments` | array of object | yes |   | Every payment, in the order they are taken |
| `payments[].amount` | number | yes |   |   |
| `payments[].from` | string | yes |   | When the first of them is taken |
| `payments[].every` | object or null | yes |   | How often; null: one payment by itself |
| `payments[].every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `payments[].every.count` | number | yes |   |   |
| `payments[].times` | number or null | yes |   | How many; null: until the customer leaves |
| `committedUntil` | string or null | yes |   | The contract's last moment; null with no contract |
| `movesAt` | string or null | yes |   | When the price moves to the next one |
| `stopsAt` | string or null | yes |   | It stops by itself with its contract, then |
| `leaving` | object or null | yes |   | What leaving takes for somebody who joins now, kept as it is when they join |
| `leaving.notice` | object or null | yes |   |   |
| `leaving.notice.unit` | `"days"`, `"weeks"`, `"months"`, `"payments"` | yes |   |   |
| `leaving.notice.count` | number | yes |   |   |
| `leaving.early` | object or null | yes |   | What leaving before the contract ends takes |
| `leaving.early.how` | `"staff"`, `"free"`, `"amount"`, `"share"` | yes |   |   |
| `leaving.early.amount` | number |   |   |   |
| `leaving.early.percent` | number |   |   |   |
| `leaving.reasons` | array of string | yes |   | What makes leaving free, with proof |
| `leaving.payments` | number or null | yes |   | Payments the contract comes to |
| `startChoice` | object or null | yes |   | The first and last later day they may start on; null: it starts today |
| `startChoice.from` | string | yes |   |   |
| `startChoice.to` | string | yes |   |   |
| `startsOn` | string or null | yes |   | The day it starts, when one was chosen |
| `endsAt` | string or null | yes |   | When a plan paid once ends by itself |
| `offer` | object or null | yes |   | What makes this cheaper than the usual price; null: nothing does |
| `offer.title` | string | yes |   | The offer, or the price for some people |
| `offer.usual` | number | yes |   | One payment without it, in minor units |
| `offer.gift` | string or null | yes |   | Something given free with it |
| `offer.standing` | object or null | yes |   | Theirs only while something stays true; what is paid once it does not |
| `offer.standing.until` | string or null | yes |   | The last day of the proof it stands on; null: no day is known |
| `offer.standing.after` | object | yes |   |   |
| `offer.standing.after.amount` | number | yes |   |   |
| `offer.standing.after.every` | object | yes |   |   |
| `offer.standing.after.every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `offer.standing.after.every.count` | number | yes |   |   |
| `code` | `"applied"`, `"better_offer"`, `"not_valid"` or null | yes |   | What came of the code: it applies, a better offer already does, or it does not |

## subscription.resume

Keep a subscription going that somebody is leaving, before its last day, or take back a request to leave: payments carry on as they were. Staying in a last period that was cut short takes the rest of that period at once; a leaving fee not taken yet is not charged. A signed-in customer resumes their own; staff any, with the subscriptions:manage permission. An end date set at the provider another way is refused: staff change it there. One ending because its holder gets too old for the plan carries on when staff resume it; a customer chooses another plan instead (me.family.tooOldAnswer). Asked of the payment provider: the subscription shows it once the provider confirms. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"` or null | yes |   | Whether the payment provider was asked: sent, waiting for approval, or no clear answer (it may have been sent); null: there was nothing to ask. A refusal is an error and changes nothing |
| `requested` | `true` | yes |   | Asked of the provider; the subscription shows it once the provider confirms |

## subscription.start

Start a subscription to a plan (a record of an object sold every week, month or year), as a signed-in customer, a guest (with an email address) or staff for someone. Opens the payment provider's own page, which takes the card; the provider charges each period on its own schedule, after the plan's free trial when it has one. A trial is one per person per plan, and only for a signed-in customer (or staff with subscriptions:manage starting it for a person): a guest is charged from the start, and `noTrial` says why no trial was given. Starting again while the page you opened with a trial is still open gives that page. A signed-in customer with a continuation offer (moving their subscription from another platform) takes it with `offerId`: free until their paid-up date, then charged, with no trial on top; with under 48 hours left it is charged at once. Nobody starts one without the agreements the business needs for the plan (its terms, a waiver): refused with rule agreements_due and the documents while any is due, a continuation offer included (a guest passes their acceptances in `agreements`; a signed-in customer agrees first; staff send a link or record paper). The host prices it from the plan: no price is sent, only which of the plan's prices (`priceId`) when it has several, kept as it is now whatever happens to the plan later. Coming back to `returnUrl` changes nothing: the subscription exists once the provider confirms it. Returns the page's address and what will be charged, in minor units.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `anyway`, `leaveOutFees` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plan` | object | yes |   |   |
| `plan.object` | string | yes | min length 1, max length 80 | The plan's object |
| `plan.id` | string | yes | min length 1, max length 64 | The plan |
| `priceId` | string |   | min length 1, max length 64 | The plan's price to join on; needed when the plan has several |
| `location` | string |   | min length 1, max length 64 | The home location of someone new here: whose price they pay. Kept as theirs. Refused (rule home_location) when it is not the home location they have, which is the main one for anybody who already holds something and never chose |
| `returnUrl` | string | yes | min length 1, max length 2000 | Where the payer comes back to |
| `email` | string |   | max length 320 | The payer's email. Required unless the caller is a signed-in customer. |
| `offerId` | string |   | min length 1, max length 64 | Take your continuation offer (subscription.offer.mine): free until its date, then charged. A signed-in customer's own offer only. |
| `holderPersonId` | string |   | min length 1, max length 64 | The Person who holds what it gives, when not the payer: a child whose parent pays. A signed-in customer names a child linked to them; staff anyone. The payer is billed; the trial and access are the holder's. |
| `agreements` | array of object |   | at most 20 | A visitor without an account only: what they agreed to on the way to paying, one entry per document the host says is due (each document's current version, the name they typed, a signature for a document agreed to by drawing, every answer for a health form). A signed-in customer agrees first (me.agreements.accept); staff never agree for anyone. |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version's id (agv_…) the visitor read |
| `agreements[].typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |
| `code` | string |   | min length 1, max length 64 | A promo code: refused when it does not apply to this plan for this person |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |
| `leaveOutFees` | array of string |   | at most 10 | Staff only: joining fees not charged to this person, by id |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Start on a later day than today, within the days the business allows (`startChoice` of the quote): joining fees are taken now, and the first payment on that day |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `subscriptionId` | string | yes |   |   |
| `url` | string | yes |   | The provider's page |
| `amount` | number | yes |   |   |
| `currency` | string | yes |   |   |
| `interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `intervalCount` | number | yes |   | Paid every this many of `interval` |
| `today` | number | yes |   | Paid on the provider's page now, joining fees with it, in minor units |
| `fees` | array of object | yes |   | Joining fees inside `today`, charged once; none for someone already on such a plan |
| `fees[].id` | string | yes |   | The fee's record |
| `fees[].name` | string | yes |   |   |
| `fees[].amount` | number | yes |   | In minor units, tax included |
| `committedUntil` | string or null | yes |   | The contract's last moment, or null |
| `trialDays` | number or null | yes |   | The free days given; null: charged from the start |
| `freeUntil` | string or null | yes |   | Free until this moment (a continuation offer taken), then charged; else null |
| `startsOn` | string or null | yes |   | The day it starts, when one was chosen |
| `noTrial` | `"sign_in"`, `"used"`, `"permission"`, `"held"`, `"unconfirmed"`, `"continuation"` or null | yes |   | Why the plan's trial was not given: sign_in (a guest: only a signed-in customer gets a trial), used (one trial per person per plan, had already), permission (staff without subscriptions:manage), held (another page with the trial is open for this person), unconfirmed (the payment provider could not say whether an earlier page was completed; try again later for the trial), continuation (this person has an open continuation offer on this plan, or a subscription from one still running: no trial on top of it). Null otherwise |
| `waits` | boolean | yes |   | Nothing is charged yet: their bookings are on hold, and the first payment starts once that is over |
| `expiresAt` | string or null | yes |   |   |

## subscription.startInApp

Start a plan from the phone app, as the signed-in customer: as subscription.start, whose terms and price it answers, with the payment provider's page opened in the app's browser sheet. Only a plan used in person; one used online is refused (rule online_only) and bought on the website, and every one is while the business has paying in the app turned off. Coming back to the app changes nothing: ask subscription.inAppState.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plan` | object | yes |   |   |
| `plan.object` | string | yes | min length 1, max length 80 | The plan's object |
| `plan.id` | string | yes | min length 1, max length 64 | The plan |
| `priceId` | string |   | min length 1, max length 64 | The plan's price to join on; needed when the plan has several |
| `location` | string |   | min length 1, max length 64 | The home location of someone new here: whose price they pay. Kept as theirs. Refused (rule home_location) when it is not the home location they have, which is the main one for anybody who already holds something and never chose |
| `offerId` | string |   | min length 1, max length 64 | Take your continuation offer (subscription.offer.mine): free until its date, then charged. A signed-in customer's own offer only. |
| `holderPersonId` | string |   | min length 1, max length 64 | The Person who holds what it gives, when not the payer: a child whose parent pays. A signed-in customer names a child linked to them; staff anyone. The payer is billed; the trial and access are the holder's. |
| `code` | string |   | min length 1, max length 64 | A promo code: refused when it does not apply to this plan for this person |
| `startsOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Start on a later day than today, within the days the business allows (`startChoice` of the quote): joining fees are taken now, and the first payment on that day |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `subscriptionId` | string | yes |   |   |
| `url` | string | yes |   | The provider's page |
| `amount` | number | yes |   |   |
| `currency` | string | yes |   |   |
| `interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `intervalCount` | number | yes |   | Paid every this many of `interval` |
| `today` | number | yes |   | Paid on the provider's page now, joining fees with it, in minor units |
| `fees` | array of object | yes |   | Joining fees inside `today`, charged once; none for someone already on such a plan |
| `fees[].id` | string | yes |   | The fee's record |
| `fees[].name` | string | yes |   |   |
| `fees[].amount` | number | yes |   | In minor units, tax included |
| `committedUntil` | string or null | yes |   | The contract's last moment, or null |
| `trialDays` | number or null | yes |   | The free days given; null: charged from the start |
| `freeUntil` | string or null | yes |   | Free until this moment (a continuation offer taken), then charged; else null |
| `startsOn` | string or null | yes |   | The day it starts, when one was chosen |
| `noTrial` | `"sign_in"`, `"used"`, `"permission"`, `"held"`, `"unconfirmed"`, `"continuation"` or null | yes |   | Why the plan's trial was not given: sign_in (a guest: only a signed-in customer gets a trial), used (one trial per person per plan, had already), permission (staff without subscriptions:manage), held (another page with the trial is open for this person), unconfirmed (the payment provider could not say whether an earlier page was completed; try again later for the trial), continuation (this person has an open continuation offer on this plan, or a subscription from one still running: no trial on top of it). Null otherwise |
| `waits` | boolean | yes |   | Nothing is charged yet: their bookings are on hold, and the first payment starts once that is over |
| `expiresAt` | string or null | yes |   |   |

## subscription.unpause

End a subscription's pause now, before its date: the payment provider resumes it and charges a new period from today, less what was paid for and not used, with the fee for the days it was paused; what it gives starts again once the provider confirms. Or withdraw a pause that has not started. Refused while a suspension stops their payments. A signed-in customer ends their own; staff any, with subscriptions:manage. A person decides, not an AI assistant.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `reason` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Subscription id (sbs_…) |
| `seen` | object |   |   | What the person was shown before confirming (minor units). Refused, `figures_changed`, when it is no longer what it comes to |
| `seen.backOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `seen.fee` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `seen.nextPayment` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `reason` | string |   | min length 1, max length 500, default `"Back early"` | Why |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `asked` | `"sent"`, `"pending"`, `"unknown"` | yes |   | Whether the payment provider was asked: sent; pending: it waits for approval; unknown: it may or may not have been (its next event decides) |
| `requested` | `true` | yes |   |   |
