---
title: "repeat.* operations"
description: "The core operations named repeat.*"
sidebar:
  label: "repeat"
editUrl: false
---

## repeat.ask

Platform use only (the minute cron, as the host): a repeat's weekly class has no class at its time any more. It books nothing until someone says whether to follow the new time.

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
| `suggests` | object or null | yes |   |   |
| `suggests.weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `suggests.minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `suggests.location` | string or null |   | default `null` | Where the class is now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## repeat.left

How many uses are left, in all, on what paid for the last one a repeat booked (a pack of 10): null when it was not booked, or is paid from something that is unlimited or starts again each week or month. For the message that a pack is nearly used up. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `left` | integer or null | yes |   |   |

## repeat.may

Whether someone may set a repeat of their own on a record (a class): why is nobody when the organisation has repeats off, plans when nothing they hold allows it, null when they may. Staff may name any person; a signed-in customer asks about themselves or a child they act for. Staff may always set one for them. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object whose records are repeats |
| `on` | string | yes | min length 1, max length 64 | The class |
| `person` | string |   | min length 1, max length 64 | Left out: the customer asking |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `may` | boolean | yes |   |   |
| `why` | `"nobody"`, `"plans"` or null | yes |   |   |

## repeat.settle

Platform use only (the minute cron, as the host): note on a repeat that a class was not booked, and why. It is tried again on the next one.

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
| `reason` | string | yes | min length 1, max length 100 |   |
| `through` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | How far this deals with, when sooner than the class starts (one moved later) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## repeat.take

Platform use only (the minute cron, as the host): book one repeat's place on one class, as booking opens for its person, judged by every rule their own booking would meet; or, with wait, join the class's waitlist. Notes the class as dealt with in the same batch.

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
| `on` | string | yes | min length 1, max length 64 | The class |
| `wait` | boolean |   | default `false` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | string | yes |   |   |
