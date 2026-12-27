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
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"staffed_only"`, `"needs"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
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
| `way` | `"staff"`, `"code"` | yes |   | staff: staff let people in; code: one door code, shown in the app to who may come in |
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
| `way` | `"staff"`, `"code"` |   |   | staff: staff let people in; code: one door code, shown in the app to who may come in |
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
