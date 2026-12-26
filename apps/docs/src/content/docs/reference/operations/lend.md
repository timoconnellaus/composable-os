---
title: "lend.* operations"
description: "The core operations named lend.*"
sidebar:
  label: "lend"
editUrl: false
---

## lend.charge

Charge somebody the amount set for a thing they borrowed or hired and did not bring back. It goes on their next payment, or on an order to pay when they have none coming. Once for each, however often it is asked. Give the amount shown: it is refused when it has changed since.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The extension object whose records lend |
| `id` | string | yes | min length 1, max length 64 | What they have out |
| `amount` | number | yes | &gt; 0 | In the currency's major unit, as set |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `charged` | number | yes |   |   |
| `orderId` | string or null | yes |   |   |

## lend.options

Tool-only (a pack's tool): what can be lent, for one person: which are free from a time, what each way of having one costs them, a price for people on a plan included, and when it would be due back. Staff for any person; a signed-in customer for themselves, and only what people may take themselves. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The extension object whose records lend |
| `of` | string |   | min length 1, max length 64 | One thing that is lent. Left out: all of them |
| `personId` | string |   | min length 1, max length 64 | Staff only: who it would be for |
| `from` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it goes out: now |
| `to` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it is due back |
| `location` | string |   | min length 1, max length 64 | Only what is at this location, or at none |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes | min length 1, max length 64 |   |
| `items[].name` | string | yes |   |   |
| `items[].ways` | array of object | yes |   |   |
| `items[].ways[].each` | `"once"`, `"week"`, `"month"` | yes |   | once, or each week or month until it is given up |
| `items[].ways[].price` | number | yes |   | What it costs this person, in the currency's major unit |
| `items[].ways[].full` | number | yes |   | What it costs others |
| `items[].left` | number | yes |   | How many are free for the whole of that time |
| `items[].dueBack` | string | yes |   | When one lent once is due back |
| `items[].units` | array of object | yes |   | The free ones, to pick from: a customer's home location first |
| `items[].units[].id` | string | yes | min length 1, max length 64 |   |
| `items[].units[].name` | string | yes |   |   |
| `items[].units[].left` | number | yes |   |   |
| `items[].units[].location` | string or null | yes |   |   |
| `items[].units[].place` | string or null | yes |   | The name of its location; null with one location, or kept at none |
| `items[].units[].pooled` | boolean | yes |   | One of several alike, not a numbered one |
| `currency` | string or null | yes |   |   |

## lend.renew

Platform use only (the minute cron, as the host): the next week or month of something kept until it is given up, once the one before has ended. It is charged on the person's next payment, once for each. With no payment coming any more it is due back instead.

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
| `id` | string | yes | min length 1, max length 64 |   |
| `ended` | boolean | yes |   |   |
