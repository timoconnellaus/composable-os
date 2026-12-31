---
title: "misses.* operations"
description: "The core operations named misses.*"
sidebar:
  label: "misses"
editUrl: false
---

## misses.letOff

Let someone off a late cancel or a no-show, with a reason. The fee comes off their next payment, or comes back as credit once it was taken; the visit goes back on their plan or pass; and it stops counting, so a stop on booking ahead it led to ends. A person on the staff only, from a pack's tool: never an AI, an automation or a customer. Audited.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 1, max length 300 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `fee` | number or null | yes |   | The fee taken back, in the major unit |
| `visit` | boolean | yes |   | The visit came back |
| `lifted` | boolean | yes |   | They can book ahead again |
| `currency` | string or null | yes |   |   |

## misses.mine

How many of this year's free late cancels someone has used, and how many bookings they have missed lately against the number that stops them booking ahead. A customer reads their own, or a child's; staff give personId. Read-only.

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
| `personId` | string |   | min length 1, max length 64 | Left out: the customer asking |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `late` | object or null | yes |   |   |
| `late.allowed` | number | yes |   | How many a year cost nothing |
| `late.used` | number | yes |   |   |
| `late.year` | string | yes |   | The year they are counted in: "2027", or "2026 to 2027" |
| `missed` | object or null | yes |   |   |
| `missed.allowed` | number | yes |   | How many a year cost nothing |
| `missed.used` | number | yes |   |   |
| `missed.year` | string | yes |   | The year they are counted in: "2027", or "2026 to 2027" |
| `tooMany` | object or null | yes |   |   |
| `tooMany.most` | number | yes |   | This many stops them booking ahead |
| `tooMany.days` | number | yes |   | Counted over this many days |
| `tooMany.stopDays` | number | yes |   | For this many days |
| `tooMany.count` | number | yes |   | How many they have now |

## misses.preview

What cancelling a booking now would cost, before anyone confirms: nothing, the visit, an amount on the next payment, one of the year's free ones, or that it can't be cancelled any more; until when it was free; and how many they have missed. By the same rule and clock as the cancel itself. A customer asks of their own bookings and their children's. Read-only.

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

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cost` | `"free"`, `"used"`, `"fee"`, `"part"`, `"free_one"`, `"nothing_counted"`, `"refused"` | yes |   | free: in time. used: the visit is used. fee: used, and `fee` is charged. free_one: late, but one of the year's free ones. nothing_counted: late, but it does not count (`why`). part: it costs `charge` in place of the visit, which comes back. refused: it can't be cancelled |
| `charge` | number or null | yes |   | With part: what it costs, in minor units |
| `chargeOn` | `"next_payment"`, `"kept"`, `"there"` or null | yes |   | With part: on their next payment, kept of what they paid (the rest, `back`, comes back to them), or still to pay at the business |
| `back` | number or null | yes |   | With part: what comes back, of what they paid |
| `backTo` | `"card"`, `"credit"` or null | yes |   | With `back`: where it goes |
| `steps` | array of object | yes |   | What a cancel costs from each moment on, earliest first |
| `steps[].from` | string or null | yes |   | From when (ISO 8601); null: from when it is booked |
| `steps[].cost` | `"free"`, `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   |   |
| `steps[].charge` | number or null | yes |   | With share or amount: in minor units |
| `freeUntil` | string or null | yes |   | When a free cancel ends, or ended (ISO 8601) |
| `fee` | number or null | yes |   | In minor units of `currency`, tax included |
| `feeAfterFree` | number or null | yes |   | With free_one: what the next one costs, in minor units |
| `credit` | number or null | yes |   | For one paid on its own: the percent of its price that comes back as credit |
| `paidEach` | boolean | yes |   | Paid for on its own, not from a plan or pass |
| `currency` | string or null | yes |   |   |
| `why` | `"waitlist"`, `"taken"`, `"changed"`, `"rebooked"` or null | yes |   |   |
| `givesBack` | boolean | yes |   | With nothing_counted: the visit comes back |
| `free` | object or null | yes |   |   |
| `free.allowed` | number | yes |   | How many a year cost nothing |
| `free.used` | number | yes |   |   |
| `free.year` | string | yes |   | The year they are counted in: "2027", or "2026 to 2027" |
| `tooMany` | object or null | yes |   |   |
| `tooMany.most` | number | yes |   | This many stops them booking ahead |
| `tooMany.days` | number | yes |   | Counted over this many days |
| `tooMany.stopDays` | number | yes |   | For this many days |
| `tooMany.count` | number | yes |   | How many they have now |

## misses.settle

Platform use only (the minute cron, as the host): settle one late cancel or no-show that is due: a free one, a fee on the next payment, the visit used, or nothing; and stop booking ahead when it is one too many. Each is settled once.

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
| `outcome` | string | yes |   |   |

## misses.terms

What cancelling a booking not made yet would cost, from each moment on, for a pack's own tool to show before somebody books: the values it would be made with. By the same rule as the cancel itself. Nothing is made. Read-only.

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
| `values` | map of any | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `steps` | array of object | yes |   | What a cancel costs from each moment on, earliest first |
| `steps[].from` | string or null | yes |   | From when (ISO 8601); null: from when it is booked |
| `steps[].cost` | `"free"`, `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   |   |
| `steps[].charge` | number or null | yes |   | With share or amount: in minor units |
