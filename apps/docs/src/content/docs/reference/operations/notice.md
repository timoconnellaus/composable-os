---
title: "notice.* operations"
description: "The core operations named notice.*"
sidebar:
  label: "notice"
editUrl: false
---

## notice.again

Send a notice again to the people who have not opened it, the same way as before, at most once a day. Someone no way reached is tried again; for a new price they get the whole notice from then.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `count` | number | yes |   |   |

## notice.check

Who a notice would reach and what it would say, before it is sent: how many people and their names, who is told later or left out and why, and for a new price the soonest day it can start. Read-only: nothing is sent.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `what` | `"hours"`, `"rules"`, `"price"`, `"class"`, `"other"` | yes |   | What is changing |
| `title` | string | yes | min length 1, max length 60 |   |
| `words` | string | yes | max length 2000 | May hold {first name}, {business name} and {starts on} |
| `startsOn` | string or null | yes |   | The day it changes, in the business's time zone |
| `audience` | object or null | yes |   | Who hears; null for a new price, which goes to the people who pay it |
| `price` | object or null |   | default `null` |   |
| `price.price` | string | yes | min length 1, max length 64 |   |
| `price.location` | string or null | yes |   |   |
| `price.to` | integer | yes | ≥ 1, ≤ 100000000 | The new amount, in minor units |
| `price.joinedMonths` | integer |   | ≥ 0, ≤ 24, default `0` | People who joined less than this many months ago keep the price they joined at |
| `rule` | object or null |   | default `null` | A booking rule to change on that day; bookings made before it keep the old one |
| `rule.extension` | string | yes | min length 1, max length 40 |   |
| `rule.setting` | string | yes | min length 1, max length 40 |   |
| `rule.value` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `sendAt` | string (date-time) or null | yes |   | When to send it; null: now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `label` | string | yes |   |   |
| `count` | number | yes |   |   |
| `people` | array of object | yes |   | The first 500 |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].about` | string or null | yes |   | The child it is about, when a parent hears |
| `later` | array of object | yes |   |   |
| `later[].personId` | string | yes |   |   |
| `later[].name` | string | yes |   |   |
| `later[].about` | string or null | yes |   | The child it is about, when a parent hears |
| `later[].reason` | `"contract"`, `"changing"`, `"paused"`, `"suspended"`, `"not_started"`, `"leaving"`, `"own_price"`, `"joined_lately"`, `"no_one"`, `"child"`, `"no_way"`, `"changed_since"`, `"kept"`, `"no_parent"`, `"alert_only"`, `"late"` | yes |   |   |
| `later[].again` | string | yes |   |   |
| `leftOut` | array of object | yes |   |   |
| `leftOut[].personId` | string | yes |   |   |
| `leftOut[].name` | string | yes |   |   |
| `leftOut[].about` | string or null | yes |   | The child it is about, when a parent hears |
| `leftOut[].reason` | `"contract"`, `"changing"`, `"paused"`, `"suspended"`, `"not_started"`, `"leaving"`, `"own_price"`, `"joined_lately"`, `"no_one"`, `"child"`, `"no_way"`, `"changed_since"`, `"kept"`, `"no_parent"`, `"alert_only"`, `"late"` | yes |   |   |
| `soonest` | string or null | yes |   | The first day a new price can start |
| `tooSoon` | boolean | yes |   | The day picked is before that |
| `message` | object | yes |   |   |
| `message.title` | string | yes |   |   |
| `message.email` | string | yes |   |   |
| `message.text` | string | yes |   |   |
| `message.lines` | array of string | yes |   | What the host says about a new price, after your words |

## notice.follow

Record who a notice reached, write the new price of those who were told, and look again at those told later. The host's own cron; never called by an account.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | number | yes |   |   |

## notice.get

One notice with everyone it is for: who was told and opened it, who is told later or left out and why, and for a new price each person's first payment at it and whether it has changed. Read-only.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `what` | `"hours"`, `"rules"`, `"price"`, `"class"`, `"other"` | yes |   |   |
| `title` | string | yes |   |   |
| `words` | string | yes |   |   |
| `startsOn` | string or null | yes |   |   |
| `channels` | array of `"app"`, `"email"`, `"text"` | yes |   |   |
| `who` | string | yes |   |   |
| `state` | `"scheduled"`, `"sent"`, `"stopped"` | yes |   |   |
| `sendAt` | string | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `sentBy` | string or null | yes |   |   |
| `told` | number | yes |   |   |
| `sending` | number | yes |   | On their way now |
| `opened` | number | yes |   | Opened it signed in, in the app or on the website |
| `later` | number | yes |   |   |
| `notTold` | number | yes |   | No way of reaching them worked |
| `leftOut` | number | yes |   |   |
| `price` | object or null | yes |   |   |
| `price.plan` | string | yes |   |   |
| `price.from` | number | yes |   |   |
| `price.to` | number | yes |   |   |
| `price.currency` | string | yes |   |   |
| `price.started` | boolean | yes |   |   |
| `rest` | number | yes |   | Those who would get it if it were sent again |
| `calledOff` | boolean | yes |   | Its new price or rule was stopped before its day |
| `againAt` | string or null | yes |   | When it can be sent again; null: now |
| `canStop` | boolean | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].about` | string or null | yes |   | The child it is about, when a parent hears |
| `people[].id` | string | yes |   |   |
| `people[].state` | `"queued"`, `"waiting"`, `"told"`, `"not_told"`, `"left_out"`, `"stopped"` | yes |   |   |
| `people[].reason` | `"contract"`, `"changing"`, `"paused"`, `"suspended"`, `"not_started"`, `"leaving"`, `"own_price"`, `"joined_lately"`, `"no_one"`, `"child"`, `"no_way"`, `"changed_since"`, `"kept"`, `"no_parent"`, `"alert_only"`, `"late"` or null | yes |   |   |
| `people[].toldAt` | string or null | yes |   |   |
| `people[].openedAt` | string or null | yes |   |   |
| `people[].again` | string or null | yes |   | When someone told later is looked at again |
| `people[].price` | object or null | yes |   |   |
| `people[].price.from` | number | yes |   |   |
| `people[].price.to` | number | yes |   |   |
| `people[].price.on` | string | yes |   | Their first payment at the new price |
| `people[].price.leaveBefore` | string | yes |   |   |
| `people[].price.now` | `"coming"`, `"changed"`, `"leaving"`, `"kept"` | yes |   |   |

## notice.keepPrice

Let one person keep the price they pay, though they were or would be told of a new one, with a reason that is recorded. Someone already told gets a message that theirs stays. Not once they have paid the new price.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Their row in notice.get |
| `reason` | string | yes | min length 1, max length 300 | Kept in the history |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | boolean | yes |   | They were sent a message that it stays |

## notice.list

What customers were told, the newest first: when, how, how many heard and how many opened it. Read-only.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].what` | `"hours"`, `"rules"`, `"price"`, `"class"`, `"other"` | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].startsOn` | string or null | yes |   |   |
| `items[].channels` | array of `"app"`, `"email"`, `"text"` | yes |   |   |
| `items[].who` | string | yes |   |   |
| `items[].state` | `"scheduled"`, `"sent"`, `"stopped"` | yes |   |   |
| `items[].sendAt` | string | yes |   |   |
| `items[].sentAt` | string or null | yes |   |   |
| `items[].sentBy` | string or null | yes |   |   |
| `items[].told` | number | yes |   |   |
| `items[].sending` | number | yes |   | On their way now |
| `items[].opened` | number | yes |   | Opened it signed in, in the app or on the website |
| `items[].later` | number | yes |   |   |
| `items[].notTold` | number | yes |   | No way of reaching them worked |
| `items[].leftOut` | number | yes |   |   |
| `items[].price` | object or null | yes |   |   |
| `items[].price.plan` | string | yes |   |   |
| `items[].price.from` | number | yes |   |   |
| `items[].price.to` | number | yes |   |   |
| `items[].price.currency` | string | yes |   |   |
| `items[].price.started` | boolean | yes |   |   |
| `items[].rest` | number | yes |   | Those who would get it if it were sent again |
| `items[].calledOff` | boolean | yes |   | Its new price or rule was stopped before its day |
| `items[].againAt` | string or null | yes |   | When it can be sent again; null: now |
| `items[].canStop` | boolean | yes |   |   |

## notice.options

What a notice to customers can be about and who it can go to: the prices paid each period, the booking rules that can change on a day, plans, locations and coming classes, and which ways of sending are set up. Read-only.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `settings` | object | yes |   |   |
| `settings.noticeDays` | number | yes |   | Days between telling someone and the first day of a new price |
| `settings.leaveDays` | number | yes |   | Days after being told that they can leave with no fee |
| `settings.skipContracts` | boolean | yes |   | People in a contract keep their price until it ends |
| `settings.riseOn` | boolean | yes |   | Whether a new price can go to people who have already joined |
| `prices` | array of object | yes |   |   |
| `prices[].price` | string | yes |   |   |
| `prices[].location` | string or null | yes |   | The location whose own price it is; null: the usual |
| `prices[].planId` | string | yes |   |   |
| `prices[].plan` | string | yes |   |   |
| `prices[].amount` | number | yes |   | In minor units |
| `prices[].currency` | string | yes |   |   |
| `prices[].every` | object | yes |   |   |
| `prices[].every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `prices[].every.count` | number | yes |   |   |
| `rules` | array of object | yes |   | Empty for an account that cannot change them |
| `rules[].extension` | string | yes |   |   |
| `rules[].setting` | string | yes |   |   |
| `rules[].name` | string | yes |   |   |
| `rules[].as` | `"minutes"`, `"days"` | yes |   |   |
| `rules[].value` | number | yes |   |   |
| `rules[].min` | number | yes |   |   |
| `rules[].max` | number | yes |   |   |
| `plans` | array of object | yes |   |   |
| `plans[].id` | string | yes |   |   |
| `plans[].title` | string | yes |   |   |
| `locations` | array of object | yes |   |   |
| `locations[].id` | string | yes |   |   |
| `locations[].name` | string | yes |   |   |
| `classes` | array of object | yes |   |   |
| `classes[].object` | string | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string | yes |   |   |
| `classes[].startsAt` | string | yes |   |   |
| `classes[].booked` | number | yes |   |   |
| `ready` | object | yes |   |   |
| `ready.app` | boolean | yes |   |   |
| `ready.email` | boolean | yes |   |   |
| `ready.text` | boolean | yes |   |   |
| `today` | string | yes |   | The business's own date |

## notice.send

Tell people about a change, now or at a time you pick: new hours, a rule, a class, or a new price for people who have already joined. It is not marketing, so someone who turned off news and offers still hears; never put an offer in it. A new price needs the business's days of notice, and each person's own first payment at it is worked out and told. A person sends it.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `what` | `"hours"`, `"rules"`, `"price"`, `"class"`, `"other"` | yes |   | What is changing |
| `title` | string | yes | min length 1, max length 60 |   |
| `words` | string | yes | max length 2000 | May hold {first name}, {business name} and {starts on} |
| `startsOn` | string or null | yes |   | The day it changes, in the business's time zone |
| `audience` | object or null | yes |   | Who hears; null for a new price, which goes to the people who pay it |
| `price` | object or null |   | default `null` |   |
| `price.price` | string | yes | min length 1, max length 64 |   |
| `price.location` | string or null | yes |   |   |
| `price.to` | integer | yes | ≥ 1, ≤ 100000000 | The new amount, in minor units |
| `price.joinedMonths` | integer |   | ≥ 0, ≤ 24, default `0` | People who joined less than this many months ago keep the price they joined at |
| `rule` | object or null |   | default `null` | A booking rule to change on that day; bookings made before it keep the old one |
| `rule.extension` | string | yes | min length 1, max length 40 |   |
| `rule.setting` | string | yes | min length 1, max length 40 |   |
| `rule.value` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `sendAt` | string (date-time) or null | yes |   | When to send it; null: now |
| `channels` | array of `"app"`, `"email"`, `"text"` | yes | at least 1, at most 3 | A new price always goes by email too |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"scheduled"`, `"sent"` | yes |   |   |
| `count` | number | yes |   |   |

## notice.settings.get

How a new price is told to people who have already joined: days of notice, days they can leave with no fee, whether people in a contract keep theirs until it ends, and whether it can be done at all. Read-only.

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
| `noticeDays` | number | yes |   | Days between telling someone and the first day of a new price |
| `leaveDays` | number | yes |   | Days after being told that they can leave with no fee |
| `skipContracts` | boolean | yes |   | People in a contract keep their price until it ends |
| `riseOn` | boolean | yes |   | Whether a new price can go to people who have already joined |

## notice.settings.update

Change how a new price is told to people who have already joined, or turn it on. A notice already sent keeps what it was sent with. Admins only, and only a human can call it.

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
| `noticeDays` | integer |   | ≥ 7, ≤ 365 |   |
| `leaveDays` | integer |   | ≥ 0, ≤ 365 |   |
| `skipContracts` | boolean |   |   |   |
| `riseOn` | boolean |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `noticeDays` | number | yes |   | Days between telling someone and the first day of a new price |
| `leaveDays` | number | yes |   | Days after being told that they can leave with no fee |
| `skipContracts` | boolean | yes |   | People in a contract keep their price until it ends |
| `riseOn` | boolean | yes |   | Whether a new price can go to people who have already joined |

## notice.start

Send the notices whose time has come, and change the rules whose day it is. The host's own cron; never called by an account.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | number | yes |   |   |
| `rules` | number | yes |   |   |

## notice.stop

Stop a notice that has not been sent, or a new price or rule before its day. Everyone keeps the price they pay, and people already told of a new one get a message that it stays.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 1, max length 300 | Kept in the history |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | number | yes |   | People sent a message that their price stays |

## notice.test

Email yourself what a notice would say, with your own name in it, before sending it. For a new price the amounts are the plan's and the day is the one picked.

|  |  |
| --- | --- |
| Permission | `notices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `what` | `"hours"`, `"rules"`, `"price"`, `"class"`, `"other"` | yes |   | What is changing |
| `title` | string | yes | min length 1, max length 60 |   |
| `words` | string | yes | max length 2000 | May hold {first name}, {business name} and {starts on} |
| `startsOn` | string or null | yes |   | The day it changes, in the business's time zone |
| `audience` | object or null | yes |   | Who hears; null for a new price, which goes to the people who pay it |
| `price` | object or null |   | default `null` |   |
| `price.price` | string | yes | min length 1, max length 64 |   |
| `price.location` | string or null | yes |   |   |
| `price.to` | integer | yes | ≥ 1, ≤ 100000000 | The new amount, in minor units |
| `price.joinedMonths` | integer |   | ≥ 0, ≤ 24, default `0` | People who joined less than this many months ago keep the price they joined at |
| `rule` | object or null |   | default `null` | A booking rule to change on that day; bookings made before it keep the old one |
| `rule.extension` | string | yes | min length 1, max length 40 |   |
| `rule.setting` | string | yes | min length 1, max length 40 |   |
| `rule.value` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `sendAt` | string (date-time) or null | yes |   | When to send it; null: now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `to` | string | yes |   |   |
