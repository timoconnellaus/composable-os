---
title: "state.* operations"
description: "The core operations named state.*"
sidebar:
  label: "state"
editUrl: false
---

## state.after

Platform use only (the minute cron, as the host): make one record's timed move (a declaration's `states.after`, such as a booking still booked after its class becoming a no-show), from the state it was read in or not at all, once it is due.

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
| `rule` | integer | yes | ≥ 0, ≤ 3 | Which of the object's timed moves |
| `from` | string | yes | min length 1, max length 100 | The state it was read in |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | string | yes |   |   |

## state.ahead

Which of these records will be moved by themselves before their moment, and when: a booking whose place is given away if they have not come by then, or a class with fewer people than it needs, with how many it needs and has, and whether the host makes the move itself or a person has to say. A record that none of it applies to, or that was said to go on, is left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object, such as bookings.class |
| `ids` | array of string | yes | at least 1, at most 200 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].at` | string | yes |   | When it is looked at |
| `items[].to` | string | yes |   | The state it is moved to |
| `items[].needs` | number or null | yes |   | Fewer than this and it is moved, or asked about; null: it needs no number |
| `items[].has` | number or null | yes |   |   |
| `items[].byItself` | boolean | yes |   | False: nothing happens until a person says |

## state.resolve

From a tool: which state a requested move (such as `cancel`) would move a record to now, decided by the host's clock and the object's windows exactly as the write would decide it (a cancel more than the late-cancel time before a class is `cancelled`, later `late_cancelled`). Writes nothing. Refused with the rule's details when no state may be entered now. A customer asks only of their own records. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `request` | string | yes | min length 1, max length 40 | The request's name, e.g. cancel |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | string | yes |   | The state the request would enter now |
| `label` | string | yes |   |   |
| `from` | string or null | yes |   | The state the record is in |
| `until` | string or null | yes |   | When the move's window closes (ISO 8601): until then the request enters `state` (a cancel in time is cancelled until the late-cancel time). Null when its window has no end. |
| `adultToo` | object or null | yes |   | The adult whose own place, made for this child, is given back with it |
| `adultToo.name` | string | yes |   |   |
| `adultToo.self` | boolean | yes |   | The one asking |
| `adultToo.makeUp` | boolean | yes |   | They get a make-up for it (`allowance.makeUp`): said to them and to staff only |
| `guests` | array of string | yes |   | The first names of the guests they bring, whose places are given back with it |
