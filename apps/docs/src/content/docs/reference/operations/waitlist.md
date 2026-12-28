---
title: "waitlist.* operations"
description: "The core operations named waitlist.*"
sidebar:
  label: "waitlist"
editUrl: false
---

## waitlist.answer

Answer an ask about a place that came free: yes moves the waiting record into the place kept for it and spends what that spends; no passes the place to the next, and the record stays on the waitlist. A customer answers for their own record or a linked child's; staff for anyone. Refused when the time to say yes has passed or it was answered already (rule waitlist, reason gone), when it is not waiting (not_waiting) or was never asked (not_asked). A yes that cannot be booked is refused with the reason (all that booking it themselves would ask of them: on hold, their age, what it needs first, a parent's signature, whom to call, agreements, gear), and the ask stays open until its time.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `yes` | boolean | yes |   |   |
| `gear` | array of object |   | at most 20 | With yes: how they have each thing it needs, when that is asked for now |
| `gear[].item` | string | yes | min length 1, max length 64 |   |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `adult` | object |   |   | With yes: the adult who comes with a child, when that is asked for now |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `booked` | boolean | yes |   |   |

## waitlist.ask

Platform use only (the minute cron, as the host): ask one waiter of a waitlist whether they want the place it keeps for them. They stay waiting and nothing is spent. Refused, with what would refuse the booking, when they could not be moved in; when they are no longer waiting or are being asked already; and from the cut-off on (rule waitlist, reason closed).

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
| `on` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `answerBy` | string | yes |   | Until when they may say yes (ISO 8601) |

## waitlist.moveUp

Put one person on a waitlist first: they are next for a place that comes free. Everyone else keeps their order behind them. Refused when they are no longer waiting.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 | The waiting record (a booking) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Their place before (1 is next) |

## waitlist.offer

Offer a free place to one person on a waitlist by hand, before those ahead of them: they are told, and the place is kept for them until they answer or their time to say yes runs out (`answerBy`). Works whichever way the business gives its places, at any hour. Refused when no place is free (rule waitlist, reason none_free), when they are being asked already (asked), once the waitlist has closed (closed), and with the reason when they could not be booked (nothing to pay with, on hold, their age).

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 | The waiting record (a booking) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `answerBy` | string | yes |   | Until when they may say yes (ISO 8601) |

## waitlist.passOver

Platform use only (the minute cron, as the host): note on a waiter that it could not be moved in when a place was free, and why (its spend was refused). It stays waiting.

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
| `on` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 1, max length 200 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## waitlist.position

Where a waiting record (a booking on a class's waitlist) stands: its position (1 is next) and how many are waiting. Staff any; a signed-in customer only their own record (anyone else's is not found). Never who the others are. Null position when it is not waiting.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `position` | integer or null | yes |   |   |
| `waiting` | integer or null | yes |   |   |

## waitlist.promote

Platform use only (the minute cron, as the host): move one waiter of a waitlist into the place the waitlist holds for it, from waiting or not at all, before the cut-off. Spends what the move spends. Refused when the record is no longer waiting, the cut-off has passed (rule waitlist, reason closed), there is no place (rule capacity) or the spend is refused (rule allowance).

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
| `on` | string | yes | min length 1, max length 64 | The record it waits on (the class): it must still be |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `promoted` | `true` | yes |   |   |

## waitlist.release

Platform use only (the minute cron, as the host): give back to everyone the places a waitlist holds on one record (a class) that were held at or before `before` and that nobody waiting could take, or that the cut-off has reached. One is kept for each waiter being asked about a place.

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
| `object` | string | yes | min length 1, max length 81 | The claimant object whose waitlist it is |
| `on` | string | yes | min length 1, max length 64 | The record whose places are held |
| `before` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | string | yes |   |   |

## waitlist.tell

Platform use only (the minute cron, as the host): note that somebody is told a place is open to anyone, once for each place that comes free: a waiter, or a record that asks only to be told. Whatever tells them starts from that note.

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
| `object` | string | yes | min length 1, max length 81 | The waiting object, or the one that asks only to be told |
| `id` | string | yes | min length 1, max length 64 |   |
| `on` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
