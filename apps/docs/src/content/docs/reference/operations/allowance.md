---
title: "allowance.* operations"
description: "The core operations named allowance.*"
sidebar:
  label: "allowance"
editUrl: false
---

## allowance.get

How many uses a pass, membership or other allowance holder has spent and has left, in the period containing `at` (default now): this week or month (from Monday, or the 1st, in its time zone), or in all for a pass of N. Staff also get its uses per period (null is unlimited), whether it can be spent (live), and the dates it is valid between; a signed-in customer reads their own only, with the terms their own record shows them. Anyone else's is not found. Read-only: uses are spent by booking.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | An extension object that holds an allowance |
| `id` | string | yes | min length 1, max length 64 |   |
| `at` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | The time to read the period of (a class's start), ISO 8601; default now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `personId` | string or null |   |   | Staff only |
| `uses` | number or null |   |   | Uses per period; null is unlimited. Left out when the caller may not read it |
| `per` | `"total"`, `"week"`, `"month"` |   |   |   |
| `zone` | string |   |   | The time zone weeks and months are counted in |
| `validFrom` | string or null |   |   |   |
| `validUntil` | string or null |   |   | A spender's time must be before this |
| `live` | boolean |   |   | Its state lets it be spent (not paused, used up, ended or void) |
| `at` | string | yes |   | The time the period was read for |
| `payable` | boolean | yes |   | It can pay for something at `at`: live, out of the Trash and within its dates (uses aside) |
| `period` | object | yes |   |   |
| `period.key` | string | yes |   | total, week:&lt;Monday's local date&gt; or month:&lt;YYYY-MM&gt; |
| `period.startsAt` | string | yes |   |   |
| `period.endsAt` | string | yes |   |   |
| `period.used` | number | yes |   |   |
| `period.left` | number or null | yes |   | Uses that can still be spent in it; 0 when the holder cannot pay then, null when unlimited |

## allowance.list

allowance.get for up to 50 holders of one object at once (a customer's passes): each one's numbers in the period containing `at` (default now), and whether it can pay then. Staff any; a signed-in customer their own only: an id they cannot see is left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | An extension object that holds an allowance |
| `ids` | array of string | yes | at least 1, at most 50 |   |
| `at` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string or null |   |   | Staff only |
| `items[].uses` | number or null |   |   | Uses per period; null is unlimited. Left out when the caller may not read it |
| `items[].per` | `"total"`, `"week"`, `"month"` |   |   |   |
| `items[].zone` | string |   |   | The time zone weeks and months are counted in |
| `items[].validFrom` | string or null |   |   |   |
| `items[].validUntil` | string or null |   |   | A spender's time must be before this |
| `items[].live` | boolean |   |   | Its state lets it be spent (not paused, used up, ended or void) |
| `items[].at` | string | yes |   | The time the period was read for |
| `items[].payable` | boolean | yes |   | It can pay for something at `at`: live, out of the Trash and within its dates (uses aside) |
| `items[].period` | object | yes |   |   |
| `items[].period.key` | string | yes |   | total, week:&lt;Monday's local date&gt; or month:&lt;YYYY-MM&gt; |
| `items[].period.startsAt` | string | yes |   |   |
| `items[].period.endsAt` | string | yes |   |   |
| `items[].period.used` | number | yes |   |   |
| `items[].period.left` | number or null | yes |   | Uses that can still be spent in it; 0 when the holder cannot pay then, null when unlimited |

## allowance.makeUp

Tool-only (a pack's tool): the make-up that goes with a booking. For one still held, what cancelling it now into the state `to` would give; for one cancelled, the make-up it gave. `why` says why there is none. Staff any; a signed-in customer their own, or a child's. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | An object that spends an allowance |
| `id` | string | yes | min length 1, max length 64 |   |
| `to` | string |   | min length 1, max length 100 | The state a cancel would enter now |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gives` | boolean | yes |   |   |
| `id` | string or null | yes |   | The make-up, once it is given |
| `own` | boolean | yes |   | What paid is a make-up itself: `back`, it is theirs again; `too_late`, it is used |
| `until` | string or null | yes |   | The moment it ends; null: it does not |
| `why` | `"off"`, `"too_late"`, `"most"`, `"back"`, `"nothing"` or null | yes |   | back: what paid gets it back instead. nothing: no use was spent |
| `notice` | number or null | yes |   | For too_late: the minutes before that it needs |
| `most` | number or null | yes |   | For most: how many one person may have |
| `over` | `"at_once"`, `"month"`, `"term"` or null | yes |   | For most: what they are counted over |

## allowance.options

Tool-only (a pack's tool): what a person holds that could pay for something not made yet (a booking, an appointment), judged as making it now would be: the pass or membership the host would spend first, then the others that can pay, then those that cannot with the reason. Each says the uses left then; `uses` is how many this one takes. Staff any person; a signed-in customer themselves or a child linked to them, and only what they may read. Read-only: nothing is held or spent.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | An extension object that spends an allowance |
| `values` | map of string or number or null | yes |   | The values it would be made with: what it is for, and when |
| `personId` | string |   | min length 1, max length 64 | Left out: the caller |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `uses` | number | yes |   | How many uses it takes |
| `items` | array of object | yes |   |   |
| `items[].object` | string | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].title` | string or null | yes |   |   |
| `items[].reason` | string or null | yes |   | Why it cannot pay; null when it can |
| `items[].left` | number or null | yes |   | Uses left then; null is unlimited |
| `items[].uses` | number | yes |   | How many of its uses this takes |
| `items[].starts` | `"booking"`, `"visit"`, `"staff"` or null | yes |   | Its days have not begun: what begins them; null once they have |
| `items[].until` | string or null | yes |   | When it ends, where the caller may read it |
