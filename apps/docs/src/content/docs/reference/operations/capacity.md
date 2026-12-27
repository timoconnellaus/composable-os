---
title: "capacity.* operations"
description: "The core operations named capacity.*"
sidebar:
  label: "capacity"
editUrl: false
---

## capacity.clashes

Who holds a place on some records (classes) and has another at the same time: for telling staff who a change of time puts in two places at once. Give startsAt and endsAt to ask about one record's new time before it is changed; without them, as each is now. Changes nothing, at most 100 people.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 |   |
| `ids` | array of string | yes | at least 1, at most 200 |   |
| `startsAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `endsAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `clashes` | array of object | yes |   |   |
| `clashes[].on` | string | yes |   | The record they hold a place on |
| `clashes[].person` | object | yes |   |   |
| `clashes[].person.id` | string | yes |   |   |
| `clashes[].person.name` | string | yes |   |   |
| `clashes[].other` | object | yes |   |   |
| `clashes[].other.id` | string | yes |   |   |
| `clashes[].other.title` | string or null | yes |   | What it is of (the class) |
| `clashes[].other.startsAt` | string | yes |   |   |
| `clashes[].other.endsAt` | string | yes |   |   |

## capacity.entry

When a person may take a place on each of some records (classes), and which booking limits taking one would pass: opensAt and closesAt (ISO 8601) by the class's own rules, the organisation's, and the plan or pass the person holds; limits as the most at once, the most in a day, two at the same time, two in a row. Staff may name any person, and are not bound by either; a signed-in customer asks about themselves or a child they act for; the public get the times for someone holding nothing. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | The object whose places are taken (a class) |
| `ids` | array of string | yes | at least 1, at most 200 |   |
| `person` | string |   | min length 1, max length 64 | Left out: the customer asking |
| `leaving` | string |   | min length 1, max length 64 | A record of theirs given up for the new one (a booking being moved): not counted |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entries` | array of object | yes |   |   |
| `entries[].id` | string | yes |   |   |
| `entries[].opensAt` | string or null | yes |   |   |
| `entries[].closesAt` | string or null | yes |   |   |
| `entries[].opens` | object | yes |   |   |
| `entries[].opens.holds` | boolean | yes |   | Whether a plan or pass they hold covers it |
| `entries[].opens.days` | number or null | yes |   | Days ahead it opens for them |
| `entries[].opens.holderDays` | number or null | yes |   | Days ahead it opens for someone whose plan or pass has no number of its own |
| `entries[].limits` | array of object | yes |   |   |
| `entries[].limits[].rule` | `"overlap"`, `"in_row"`, `"in_day"`, `"at_once"` | yes |   | overlap: another at the same time; in_row: straight after or before another; in_day: the most in a day; at_once: the most at once |
| `entries[].limits[].most` | number | yes |   | The limit's number; minutes for in_row |
| `entries[].limits[].count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many of theirs count towards it now |
| `entries[].limits[].other` | object |   |   | The one it is at the same time as, or next to |
| `entries[].limits[].other.id` | string | yes |   |   |
| `entries[].limits[].other.title` | string or null | yes |   | What it is of (the class) |
| `entries[].limits[].other.startsAt` | string | yes |   |   |
| `entries[].limits[].other.endsAt` | string | yes |   |   |

## capacity.get

How many places a record of an object with a capacity has left (a ticket type, a class). Staff get places, held (while someone pays), taken (paid), available, and the pool's numbers when the record draws on a parent's places. Customers and the public get only what the object shows: the number left, a low-stock warning, or available / sold out. A record something can wait for (a class) also says how many wait, never who, and when its waitlist stops moving people in, and until when a place taken now may be cancelled in time. With show exact, outsiders are also told how many places it has. Read-only; claims nothing.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares a capacity |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `status` | `"available"`, `"low"`, `"sold_out"` | yes |   | `low` only when the object shows a low-stock warning and few are left |
| `available` | number or null |   |   | Places left; null when unlimited. Shown to outsiders only when `show` allows |
| `places` | number or null |   |   |   |
| `held` | number |   |   |   |
| `taken` | number |   |   |   |
| `show` | `"exact"`, `"low"`, `"availability"` |   |   |   |
| `lowAt` | number or null |   |   |   |
| `pool` | object or null |   |   |   |
| `pool.object` | string | yes |   |   |
| `pool.id` | string | yes |   |   |
| `pool.places` | number or null | yes |   |   |
| `pool.held` | number | yes |   |   |
| `pool.taken` | number | yes |   |   |
| `pool.available` | number or null | yes |   |   |
| `waitlist` | object |   |   | Only on a record something can wait for (a class whose bookings have a waitlist) |
| `waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when it cannot be worked out |
| `waitlist.way` | `"next"`, `"ask"`, `"all"` |   |   | What happens to a place that comes free before then: next (the next person is moved in), ask (they are asked, and it is kept while they decide), all (everyone waiting is told, and the first to take it has it) |
| `waitlist.answerMinutes` | number or null |   |   | With ask: how long somebody has to say yes, in minutes |
| `waitlist.most` | number or null |   |   | The most who may wait; null for no limit |
| `waitlist.freeMinutes` | number or null |   |   | How long somebody moved in close to the start may still cancel for free, in minutes; null when no longer than anyone |
| `requests` | map of string or null |   |   | Only when what takes the places declares requests (a booking's cancel): until when each, made by one holding a place, enters its first state (cancelled in time), ISO 8601; null when that has no end or cannot be worked out |
| `gives` | map of object |   |   | Only when one holding a place is given something on the day (a class's online link): when it opens and closes (ISO 8601), never what it is (my.given answers whom it is for) |

## capacity.kept

For records whose places depend on who gives them, or that keep some for staff (a class): how many each takes now, how many people give it, how many it is over by, and how many places only staff can give out. A record with neither is left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that keeps places back |
| `ids` | array of string | yes | at least 1, at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].places` | number | yes |   | Its own places |
| `items[].limit` | number | yes |   | The most it takes now: fewer where the people giving it take fewer |
| `items[].over` | number | yes |   | How many more have a place than it takes now. Nobody loses theirs |
| `items[].each` | number or null | yes |   | Places for each person giving it; null when it has none |
| `items[].people` | number | yes |   | How many give it, with `each` |
| `items[].staff` | number | yes |   | Places only staff can give out now |
| `items[].young` | object or null | yes |   | Those under this age count as this many for each person giving it |
| `items[].young.under` | number | yes |   |   |
| `items[].young.each` | number | yes |   |   |

## capacity.settle

Platform use only (the minute cron, as the host): settle again how many of a record's places are kept back, and hand what came free to whoever waits.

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
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `hold` | number | yes |   |   |
