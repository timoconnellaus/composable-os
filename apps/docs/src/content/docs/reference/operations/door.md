---
title: "door.* operations"
description: "The core operations named door.*"
sidebar:
  label: "door"
editUrl: false
---

## door.code.get

The door code at a location, for a person on the staff who sets how people get in. Never answered to an AI, MCP, an automation or code. Each time it is read is audited, without it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string or null | yes |   | Null: none is set |

## door.code.set

Set the door code at a location, after changing it on the door itself. People who may come in see the new one the next time they look, and a phone showing the old one changes within half a minute. The code is kept encrypted, and is in no audit row. Only a person can do this.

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
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `code` | string | yes | pattern `^[0-9A-D*#]{3,12}$` | What people press on the door's keypad |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `setAt` | string | yes |   |   |

## door.events.take

Platform use only (the minute cron, as the host): what the lock company says happened, each taken once and in order. An entry is a visit; a refused try keeps the reason.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `connection` | string | yes |   |   |
| `after` | string or null | yes |   |   |
| `events` | array of object | yes | at most 1000 |   |
| `events[].id` | string | yes | min length 1, max length 200 |   |
| `events[].door` | string | yes |   |   |
| `events[].at` | string | yes |   |   |
| `events[].what` | `"opened"`, `"refused"` | yes |   |   |
| `events[].person` | string or null | yes |   |   |
| `events[].key` | string or null | yes |   |   |
| `events[].ref` | string or null | yes |   |   |
| `events[].people` | integer or null | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `taken` | number | yes |   |   |

## door.key.give

Give a person a card or a fob by its number. It opens what they may open, within a minute. Its price (the first, or the next) goes on their next payment unless charge is false. stops: an older card of theirs that stops now. The number is kept by the connection to the lock company only. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `people:cards` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `number` | string | yes | min length 1, max length 100 | As it is read or printed on the card |
| `charge` | boolean |   | default `true` |   |
| `stops` | array of string |   | at most 20, default `[]` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `label` | string | yes |   |   |
| `charged` | number | yes |   |   |

## door.key.list

One person's cards, fobs and code for the doors that open by themselves, and what the next card would cost. Never a number or a code. Read-only.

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
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cards` | boolean | yes |   | Cards and fobs open doors here |
| `codes` | boolean | yes |   | People have codes of their own here |
| `manages` | boolean | yes |   | You may give and stop them (people:cards) |
| `price` | object or null | yes |   |   |
| `price.amount` | number | yes |   |   |
| `price.currency` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].kind` | `"card"`, `"code"` | yes |   |   |
| `items[].label` | string or null | yes |   | The last letters of a card's number; null for a code |
| `items[].givenAt` | string | yes |   |   |
| `items[].givenBy` | string or null | yes |   |   |
| `items[].missing` | boolean | yes |   | The lock company's connection has no number for it: it opens nothing until given again |
| `items[].stoppedAt` | string or null | yes |   |   |
| `items[].stoppedWhy` | `"lost"`, `"returned"`, `"replaced"`, `"stopped"` or null | yes |   |   |

## door.key.stop

Stop a person's card, fob or code: lost, handed back, or stopped. Every door the lock company can reach stops taking it at once; reached false: it can't be reached, and is told as soon as it can. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `people:cards` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The card, fob or code (drk_…) |
| `why` | `"lost"`, `"returned"`, `"stopped"` | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reached` | boolean | yes |   |   |

## door.linked.events

What happened at the doors that open by themselves, newest first, for up to 90 days: who came in and how, and who was refused. several: only entries where more than one person came in and nobody has looked yet. Never a card's number or a code. Read-only.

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
| `door` | string |   | min length 1, max length 64 | The door (drl_…) |
| `personId` | string |   | min length 1, max length 64 | The person (per_…) |
| `several` | boolean |   | default `false` |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].door` | object | yes |   |   |
| `items[].door.id` | string | yes |   |   |
| `items[].door.name` | string | yes |   |   |
| `items[].door.timezone` | string | yes |   |   |
| `items[].what` | `"opened"`, `"refused"` | yes |   |   |
| `items[].person` | object or null | yes |   |   |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].how` | `"app"`, `"card"`, `"code"`, `"tablet"`, `"staff"`, `"unknown"` | yes |   |   |
| `items[].by` | string or null | yes |   | Who on the staff opened it |
| `items[].reason` | string or null | yes |   | The code of what stopped them |
| `items[].people` | number or null | yes |   | How many the door counted |
| `items[].at` | string | yes |   |   |

## door.linked.find

Ask the connected lock company which doors there are, and add the ones not listed yet, turned off. A door that is only a way out is named and never added: nobody is given entry to it. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `company` | string | yes |   |   |
| `added` | array of string | yes |   |   |
| `waysOut` | array of string | yes |   |   |

## door.linked.list

The doors that open by themselves: where each is, the room it leads to, who it opens for, whether it is on, and since when it can't be reached. company null: no lock company is connected. rooms is what a door can lead to. Read-only.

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
| `location` | string |   | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `company` | string or null | yes |   | The connection to the lock company |
| `doors` | array of object | yes |   |   |
| `doors[].id` | string | yes |   |   |
| `doors[].name` | string | yes |   |   |
| `doors[].location` | object | yes |   |   |
| `doors[].location.id` | string | yes |   |   |
| `doors[].location.name` | string | yes |   |   |
| `doors[].location.timezone` | string | yes |   |   |
| `doors[].room` | object or null | yes |   |   |
| `doors[].room.object` | string | yes |   |   |
| `doors[].room.id` | string | yes |   |   |
| `doors[].room.name` | string | yes |   |   |
| `doors[].who` | `"anyone"`, `"plans"`, `"booked"`, `"people"` | yes |   |   |
| `doors[].named` | array of object | yes |   | The plans or the people it is for |
| `doors[].named[].object` | string | yes |   |   |
| `doors[].named[].id` | string | yes |   |   |
| `doors[].named[].name` | string | yes |   |   |
| `doors[].live` | boolean | yes |   |   |
| `doors[].opens` | boolean | yes |   | On, and doors are how people get in at its location |
| `doors[].tablet` | boolean | yes |   | A code held up to the check-in tablet opens it |
| `doors[].position` | object or null | yes |   |   |
| `doors[].position.lat` | number | yes |   |   |
| `doors[].position.lng` | number | yes |   |   |
| `doors[].nearMetres` | number | yes |   |   |
| `doors[].exitChecked` | object or null | yes |   |   |
| `doors[].exitChecked.at` | string | yes |   |   |
| `doors[].exitChecked.by` | string or null | yes |   |   |
| `doors[].unreachedSince` | string or null | yes |   |   |
| `rooms` | array of object | yes |   |   |
| `rooms[].object` | string | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].name` | string | yes |   |   |

## door.linked.looked

Say that a person has looked at an entry where more than one person came in. It leaves Today. Nobody is warned by it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The entry (dle_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

## door.linked.update

Change one door: its name, where it is, the room it leads to, who it opens for (anyone who may come in; some plans; people booked in its room; people staff add), how near a phone must be, and whether it is on. Turning it on needs exitChecked: a person has checked that people can always get out of it. Only a person can do this.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The door (drl_…) |
| `name` | string |   | min length 1, max length 100 |   |
| `location` | string |   | min length 1, max length 64 |   |
| `who` | `"anyone"`, `"plans"`, `"booked"`, `"people"` |   |   |   |
| `room` | object or null |   |   |   |
| `room.object` | string | yes | max length 81 |   |
| `room.id` | string | yes | max length 64 |   |
| `named` | array of object |   | at most 200 | The plans or the people it is for, every one of them |
| `named[].object` | string | yes | max length 81 |   |
| `named[].id` | string | yes | max length 64 |   |
| `position` | object or null |   |   | Where the door is. With none, the app doesn't offer to open it |
| `position.lat` | number | yes | ≥ -90, ≤ 90 |   |
| `position.lng` | number | yes | ≥ -180, ≤ 180 |   |
| `nearMetres` | integer |   | ≥ 20, ≤ 1000 |   |
| `tablet` | boolean |   |   |   |
| `live` | boolean |   |   |   |
| `exitChecked` | `true` |   |   | People can always get out, checked now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |

## door.list.changes

Platform use only (the minute cron, as the host): whose way in may have changed since a moment, of the people the doors know, and a mark of everything that decides for all of them.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `since` | string or null | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mark` | string | yes |   |   |
| `everybody` | boolean | yes |   |   |
| `people` | array of string | yes |   |   |

## door.list.work

Platform use only (the minute cron, as the host): for some people, when each door opens for them in the next three days and with which of their keys.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of string | yes | at most 50 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entries` | array of object | yes |   |   |
| `entries[].person` | string | yes |   |   |
| `entries[].keys` | array of object | yes |   |   |
| `entries[].keys[].id` | string | yes |   |   |
| `entries[].keys[].kind` | `"card"`, `"code"` | yes |   |   |
| `entries[].doors` | array of object | yes |   |   |
| `entries[].doors[].door` | string | yes |   |   |
| `entries[].doors[].kinds` | array of `"card"`, `"code"` | yes |   |   |
| `entries[].doors[].times` | array of object | yes |   |   |
| `entries[].doors[].times[].from` | string | yes |   |   |
| `entries[].doors[].times[].until` | string | yes |   |   |

## door.log

What happened at a location's door, newest first, for up to 90 days: each time the door code was shown on someone's phone, and each person who was stopped there or at the check-in tablet, with what stopped them. Never the code, and never why someone is on hold. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `personId` | string |   | min length 1, max length 64 | The person (per_…) |
| `what` | `"shown"`, `"stopped"` |   |   |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].what` | `"shown"`, `"stopped"` | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].reason` | string or null | yes |   | What stopped them, in a few words |
| `items[].tablet` | boolean | yes |   | At the check-in tablet, not on their phone |
| `items[].at` | string | yes |   |   |
| `items[].until` | string | yes |   | The last time, for a screen left open |

## door.may

Whether a person may come in at a location right now, and the first thing that stops them: a hold, no plan, closed, outside their plan's times, something they need first, too young when nobody is on, something to sign, money owed. Also what they are booked into about now. asked code judges it as the door code on their own phone is; desk as staff and the check-in tablet do. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the person's home one |
| `asked` | `"code"`, `"desk"` |   | default `"desk"` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `comeIn` | boolean | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.label` | string | yes |   | What stops them, in a few words, for staff |
| `reason.words` | string or null | yes |   | The sentence the person reads; null for an AI |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   | What puts it right |
| `reason.from` | string or null | yes |   | When it ends by itself, if that is known |
| `reason.final` | boolean | yes |   | Nobody can let them past it; always false for an AI |
| `nobodyOn` | boolean | yes |   | Nobody is on now |
| `booked` | array of object | yes |   |   |
| `booked[].object` | string | yes |   |   |
| `booked[].id` | string | yes |   |   |
| `booked[].title` | string | yes |   |   |
| `booked[].startsAt` | string | yes |   |   |
| `booked[].came` | boolean | yes |   | Ticked as here already |

## door.open

Open a door now, for whoever is at it. Kept with who opened it, and no visit. Only a person on the staff can do this: never an AI, an automation or code.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The door (drl_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `at` | string | yes |   |   |

## door.settings.get

Read how people get in at a location: staff let them in, or one door code shown in the app; whether a code is set and since when (never the code); who may be there when nobody is on; and when each plan and pass gets in: open (any time it is open), staffed, hours (set times), bookings (only for what they have booked) or never. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `way` | `"staff"`, `"code"`, `"door"` | yes |   | staff: staff let people in; code: one door code, shown in the app to who may come in; door: doors that open by themselves (door.linked.list), which only a person can choose |
| `byApp` | boolean | yes |   | Doors: people open them from the app |
| `byCard` | boolean | yes |   | Doors: people open them with a card or a fob |
| `byCode` | boolean | yes |   | Doors: people open them with a code of their own |
| `firstKeyPrice` | integer | yes | ≥ 0, ≤ 100000 | Doors: a first card or fob, in minor units; 0: free |
| `nextKeyPrice` | integer | yes | ≥ 0, ≤ 100000 | Doors: each card or fob after the first |
| `remindWeeks` | integer or null | yes |   | Admins are reminded to change the code after this many weeks; null: never |
| `opensBefore` | integer | yes | ≥ 0, ≤ 120 | Minutes before a booking that the door opens for it |
| `aloneAge` | integer or null | yes |   | When nobody is on, only people of this age or older get in; null: any age |
| `owingDays` | integer or null | yes |   | Money owed for more than this many days keeps them out; null: never |
| `helpPhone` | any | yes |   | Who to call after hours, shown when nobody is on |
| `defibrillator` | any | yes |   | Where it is, shown when nobody is on |
| `firstAid` | any | yes |   | Where the kit is, shown when nobody is on |
| `needs` | object or null | yes |   | Levels or skills people must have first (needs.choices lists them); null: nothing |
| `needs.match` | `"all"`, `"any"` | yes | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null | yes | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `code` | object or null | yes |   | When the code was last set, and by whom; null: none is set |
| `code.setAt` | string | yes |   |   |
| `code.setBy` | string or null | yes |   |   |
| `plans` | array of object | yes |   |   |
| `plans[].object` | string | yes |   |   |
| `plans[].id` | string | yes |   |   |
| `plans[].name` | string | yes |   |   |
| `plans[].kind` | string | yes |   | Its kind's word: Plan, Pass type |
| `plans[].getsIn` | `"open"`, `"staffed"`, `"hours"`, `"bookings"`, `"never"` | yes |   |   |
| `plans[].hours` | array of object or null | yes |   |   |
| `plans[].hours.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `plans[].hours.to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `plans[].hours.days` | any | yes |   | The weekdays it starts on |
| `plans[].alone` | boolean | yes |   | They may be there when nobody is on |
| `currency` | string or null | yes |   | What the prices of cards are in; null: none is set |
| `hoursSet` | object | yes |   |   |
| `hoursSet.open` | boolean | yes |   |   |
| `hoursSet.staffed` | boolean | yes |   |   |
| `documents` | object | yes |   |   |
| `documents.door` | array of string | yes |   | What must be signed before getting in |
| `documents.alone` | array of string | yes |   | And before getting in when nobody is on |

## door.settings.update

Change how people get in at a location. Only what is given changes. way code needs a code set first (door.code.set). plans says when one plan or pass gets in: open, staffed, hours with its times (a list of days with a from and a to, several a day), bookings or never, and whether they may be there when nobody is on. It applies to the next person who asks, on their phone and at the check-in tablet. A request from an AI always waits for a person.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the main one |
| `way` | `"staff"`, `"code"`, `"door"` |   |   | staff: staff let people in; code: one door code, shown in the app to who may come in; door: doors that open by themselves (door.linked.list), which only a person can choose |
| `byApp` | boolean |   |   | Doors: people open them from the app |
| `byCard` | boolean |   |   | Doors: people open them with a card or a fob |
| `byCode` | boolean |   |   | Doors: people open them with a code of their own |
| `firstKeyPrice` | integer |   | ≥ 0, ≤ 100000 | Doors: a first card or fob, in minor units; 0: free |
| `nextKeyPrice` | integer |   | ≥ 0, ≤ 100000 | Doors: each card or fob after the first |
| `remindWeeks` | integer or null |   |   | Admins are reminded to change the code after this many weeks; null: never |
| `opensBefore` | integer |   | ≥ 0, ≤ 120 | Minutes before a booking that the door opens for it |
| `aloneAge` | integer or null |   |   | When nobody is on, only people of this age or older get in; null: any age |
| `owingDays` | integer or null |   |   | Money owed for more than this many days keeps them out; null: never |
| `helpPhone` | string or null |   |   | Who to call after hours, shown when nobody is on |
| `defibrillator` | string or null |   |   | Where it is, shown when nobody is on |
| `firstAid` | string or null |   |   | Where the kit is, shown when nobody is on |
| `needs` | object or null |   |   | Levels or skills people must have first (needs.choices lists them); null: nothing |
| `needs.match` | `"all"`, `"any"` |   | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null |   | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `plans` | array of object |   | at most 100 |   |
| `plans[].object` | string | yes | min length 1, max length 81 |   |
| `plans[].id` | string | yes | min length 1, max length 64 |   |
| `plans[].getsIn` | `"open"`, `"staffed"`, `"hours"`, `"bookings"`, `"never"` | yes |   |   |
| `plans[].hours` | array of object |   | at most 50 | For hours: the times |
| `plans[].hours[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A time on the location's own clock, HH:MM |
| `plans[].hours[].to` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | HH:MM. At or before `from`, it runs into the next day; the same as `from` is 24 hours |
| `plans[].hours[].days` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1, at most 7 | The weekdays it starts on |
| `plans[].alone` | boolean |   | default `true` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ok` | `true` | yes |   |   |
