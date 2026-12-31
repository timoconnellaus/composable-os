---
title: "reward.* operations"
description: "The core operations named reward.*"
sidebar:
  label: "reward"
editUrl: false
---

## reward.handOver

Say that a gift a person earned (words, such as a T-shirt) was handed over at the desk. Refused when it was handed over or taken back already.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The reward (rwd_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## reward.list

One person's rewards: the friends they brought and how far each has got, who brought them, the milestones they reached, and all they were given, newest first. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `friends` | array of object | yes |   |   |
| `friends[].id` | string | yes |   |   |
| `friends[].name` | string | yes |   | The friend's first name |
| `friends[].state` | `"invited"`, `"joined"`, `"given"`, `"left"`, `"late"`, `"second"`, `"not_new"` | yes |   | invited: used the link; joined: staying long enough; given; left first; late: did not join in time; second: used another customer's link first; not_new: was a customer before |
| `friends[].usedAt` | string | yes |   |   |
| `friends[].joinBy` | string | yes |   |   |
| `friends[].joinedAt` | string or null | yes |   |   |
| `friends[].readyAt` | string or null | yes |   | When their days are up |
| `friends[].payments` | number or null | yes |   | The payments they make first, where that is asked |
| `friends[].capped` | boolean | yes |   | They joined, but the most in 12 months was given already |
| `friends[].reward` | string or null | yes |   |   |
| `friends[].given` | object or null | yes |   |   |
| `friends[].given.state` | `"waiting"`, `"done"`, `"taken_back"`, `"let_go"` | yes |   | waiting: not used yet; let_go: there was no plan to add it to |
| `friends[].given.at` | string or null | yes |   |   |
| `friends[].given.what` | `"credit"`, `"off"`, `"free"`, `"words"`, `"visit"` | yes |   |   |
| `friends[].personId` | string or null | yes |   |   |
| `broughtBy` | object or null | yes |   |   |
| `broughtBy.id` | string | yes |   |   |
| `broughtBy.name` | string | yes |   |   |
| `milestones` | array of object | yes |   |   |
| `milestones[].unit` | `"visits"`, `"years"` | yes |   |   |
| `milestones[].reached` | number | yes |   |   |
| `milestones[].at` | string | yes |   |   |
| `milestones[].shoutOut` | boolean | yes |   |   |
| `rewards` | array of object | yes |   |   |
| `rewards[].id` | string | yes |   |   |
| `rewards[].why` | `"friend"`, `"joined"`, `"milestone"` | yes |   |   |
| `rewards[].what` | `"credit"`, `"off"`, `"free"`, `"words"`, `"visit"` | yes |   |   |
| `rewards[].words` | string | yes |   | What it is: $30.00 off your next payment, 4 free weeks |
| `rewards[].state` | `"waiting"`, `"done"`, `"taken_back"`, `"let_go"` | yes |   | waiting: not used yet; let_go: there was no plan to add it to |
| `rewards[].at` | string | yes |   |   |
| `rewards[].doneAt` | string or null | yes |   |   |
| `rewards[].friend` | string or null | yes |   | The first name of the friend it is for |
| `rewards[].milestone` | object or null | yes |   |   |
| `rewards[].milestone.unit` | `"visits"`, `"years"` | yes |   |   |
| `rewards[].milestone.reached` | number | yes |   |   |
| `rewards[].left` | number or null | yes |   | Money off still to come off, minor units |
| `rewards[].movedTo` | string or null | yes |   | The day free time moves their payment to |
| `rewards[].takenWhy` | string or null | yes |   |   |
| `rewards[].mayTakeBack` | boolean | yes |   |   |

## reward.settings

What the business gives: for bringing a friend (what each gets, how long the friend stays first, which plans count, the most in 12 months), a visit a customer can give away, milestones by visits or years, and perks from other businesses. All off until set. choices names the plans, passes and locations there are. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `friends` | object | yes |   |   |
| `friends.on` | boolean | yes |   |   |
| `friends.member` | object | yes |   | What who sent the link gets |
| `friends.friend` | object | yes |   | What the friend gets |
| `friends.stay` | object | yes |   | How long the friend stays, or how many payments they make, first |
| `friends.stay.unit` | `"days"`, `"payments"` | yes |   |   |
| `friends.stay.count` | integer | yes | ≥ 1, ≤ 365 |   |
| `friends.plans` | array of string or null | yes |   | The plans that count (object:id); null: every plan paid for again and again |
| `friends.most` | integer or null | yes |   | Most in 12 months; null: any |
| `friends.joinWithin` | integer | yes | ≥ 1, ≤ 365 | Days to join after using the link |
| `visit` | object | yes |   | A visit to give away |
| `visit.pass` | string or null | yes |   | The pass a friend is given; null: off |
| `visit.every` | `"month"`, `"once"` | yes |   |   |
| `visit.days` | integer | yes | ≥ 1, ≤ 90 | Days until the link runs out |
| `milestonesOn` | boolean | yes |   |   |
| `milestones` | array of object | yes | at most 40 |   |
| `milestones[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `milestones[].unit` | `"visits"`, `"years"` | yes |   |   |
| `milestones[].at` | integer | yes | ≥ 1, ≤ 10000 |   |
| `milestones[].shoutOut` | boolean | yes |   | Post it, for whoever said yes to shout-outs |
| `milestones[].give` | object | yes |   | nothing; credit that runs out; visit: one to give a friend; words: a gift by hand |
| `perks` | array of object | yes | at most 100 |   |
| `perks[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `perks[].name` | string | yes | min length 1, max length 60 | The business that gives it |
| `perks[].words` | string | yes | min length 1, max length 120 | The offer: 10% off coffee |
| `perks[].code` | string or null | yes |   | null: they show the screen |
| `perks[].picture` | string or null | yes |   | A picture from the library (med_…) |
| `perks[].plans` | array of string | yes | at most 200 | Only these plans; empty: any |
| `perks[].locations` | array of string | yes | at most 200 | Only home here; empty: anywhere |
| `perks[].months` | integer | yes | ≥ 0, ≤ 120 | After this many months as a customer |
| `words` | string | yes |   | What a customer reads of what both get for a friend |
| `currency` | string or null | yes |   |   |
| `choices` | object | yes |   |   |
| `choices.plans` | array of object | yes |   |   |
| `choices.plans[].plan` | string | yes |   | object:id |
| `choices.plans[].name` | string | yes |   |   |
| `choices.plans[].kind` | string | yes |   | Its kind's word |
| `choices.plans[].pass` | boolean | yes |   | Bought once: a pass, not a plan paid for again and again |
| `choices.locations` | array of object | yes |   |   |
| `choices.locations[].id` | string | yes |   |   |
| `choices.locations[].name` | string | yes |   |   |

## reward.shoutOut

From a pack's own code: the next milestone to post a shout-out for, marked as posted with this call. The host picks it and says the name, a first name and last initial, only for somebody who said yes to shout-outs and is grown. Null when there is none.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `next` | object or null | yes |   |   |
| `next.unit` | `"visits"`, `"years"` | yes |   |   |
| `next.reached` | number | yes |   |   |
| `next.id` | string | yes |   |   |
| `next.name` | string | yes |   |   |

## reward.step

Platform use only (the minute cron, as the host): move one friend, one reward or one milestone a step on. moved is false when there is nothing to do yet.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | boolean | yes |   |   |

## reward.takeBack

Take back a reward somebody was given, with a reason kept for staff: one that is not used yet, or as much credit as they have not spent. Refused once it is on a payment. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `orders:discount` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The reward (rwd_…) |
| `why` | string | yes | min length 1, max length 300 | Why, for staff. The person never sees it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## reward.updateSettings

Change what the business gives (reward.settings): only the parts named, each given whole. A friend who has used a link already keeps what they were promised, and milestones count from the day they are turned on. Admins, and only a person: never the assistant, an MCP client or code.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `friends` | object |   |   |   |
| `friends.on` | boolean | yes |   |   |
| `friends.member` | object | yes |   | What who sent the link gets |
| `friends.friend` | object | yes |   | What the friend gets |
| `friends.stay` | object | yes |   | How long the friend stays, or how many payments they make, first |
| `friends.stay.unit` | `"days"`, `"payments"` | yes |   |   |
| `friends.stay.count` | integer | yes | ≥ 1, ≤ 365 |   |
| `friends.plans` | array of string or null | yes |   | The plans that count (object:id); null: every plan paid for again and again |
| `friends.most` | integer or null | yes |   | Most in 12 months; null: any |
| `friends.joinWithin` | integer | yes | ≥ 1, ≤ 365 | Days to join after using the link |
| `visit` | object |   |   | A visit to give away |
| `visit.pass` | string or null | yes |   | The pass a friend is given; null: off |
| `visit.every` | `"month"`, `"once"` | yes |   |   |
| `visit.days` | integer | yes | ≥ 1, ≤ 90 | Days until the link runs out |
| `milestonesOn` | boolean |   |   |   |
| `milestones` | array of object |   | at most 40 |   |
| `milestones[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `milestones[].unit` | `"visits"`, `"years"` | yes |   |   |
| `milestones[].at` | integer | yes | ≥ 1, ≤ 10000 |   |
| `milestones[].shoutOut` | boolean | yes |   | Post it, for whoever said yes to shout-outs |
| `milestones[].give` | object | yes |   | nothing; credit that runs out; visit: one to give a friend; words: a gift by hand |
| `perks` | array of object |   | at most 100 |   |
| `perks[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `perks[].name` | string | yes | min length 1, max length 60 | The business that gives it |
| `perks[].words` | string | yes | min length 1, max length 120 | The offer: 10% off coffee |
| `perks[].code` | string or null | yes |   | null: they show the screen |
| `perks[].picture` | string or null | yes |   | A picture from the library (med_…) |
| `perks[].plans` | array of string | yes | at most 200 | Only these plans; empty: any |
| `perks[].locations` | array of string | yes | at most 200 | Only home here; empty: anywhere |
| `perks[].months` | integer | yes | ≥ 0, ≤ 120 | After this many months as a customer |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `friends` | object | yes |   |   |
| `friends.on` | boolean | yes |   |   |
| `friends.member` | object | yes |   | What who sent the link gets |
| `friends.friend` | object | yes |   | What the friend gets |
| `friends.stay` | object | yes |   | How long the friend stays, or how many payments they make, first |
| `friends.stay.unit` | `"days"`, `"payments"` | yes |   |   |
| `friends.stay.count` | integer | yes | ≥ 1, ≤ 365 |   |
| `friends.plans` | array of string or null | yes |   | The plans that count (object:id); null: every plan paid for again and again |
| `friends.most` | integer or null | yes |   | Most in 12 months; null: any |
| `friends.joinWithin` | integer | yes | ≥ 1, ≤ 365 | Days to join after using the link |
| `visit` | object | yes |   | A visit to give away |
| `visit.pass` | string or null | yes |   | The pass a friend is given; null: off |
| `visit.every` | `"month"`, `"once"` | yes |   |   |
| `visit.days` | integer | yes | ≥ 1, ≤ 90 | Days until the link runs out |
| `milestonesOn` | boolean | yes |   |   |
| `milestones` | array of object | yes | at most 40 |   |
| `milestones[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `milestones[].unit` | `"visits"`, `"years"` | yes |   |   |
| `milestones[].at` | integer | yes | ≥ 1, ≤ 10000 |   |
| `milestones[].shoutOut` | boolean | yes |   | Post it, for whoever said yes to shout-outs |
| `milestones[].give` | object | yes |   | nothing; credit that runs out; visit: one to give a friend; words: a gift by hand |
| `perks` | array of object | yes | at most 100 |   |
| `perks[].id` | string | yes | pattern `^[A-Za-z0-9_-]{1,40}$` |   |
| `perks[].name` | string | yes | min length 1, max length 60 | The business that gives it |
| `perks[].words` | string | yes | min length 1, max length 120 | The offer: 10% off coffee |
| `perks[].code` | string or null | yes |   | null: they show the screen |
| `perks[].picture` | string or null | yes |   | A picture from the library (med_…) |
| `perks[].plans` | array of string | yes | at most 200 | Only these plans; empty: any |
| `perks[].locations` | array of string | yes | at most 200 | Only home here; empty: anywhere |
| `perks[].months` | integer | yes | ≥ 0, ≤ 120 | After this many months as a customer |
