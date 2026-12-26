---
title: "charge.* operations"
description: "The core operations named charge.*"
sidebar:
  label: "charge"
editUrl: false
---

## charge.add

Add an amount to someone's next payment, as its own line: a late cancel, a lost key. They see it in their account before it is taken, and it can be taken off until then. Someone with no payment coming gets an order to pay instead. Give `occasion` when a rule adds it: the same occasion is never charged twice.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `amount` | integer | yes | ≥ 1, ≤ 100000 | In minor units, tax included |
| `title` | string | yes | min length 1, max length 120 | What they read: "Late cancel (Spin, 2 Feb)" |
| `occasion` | string |   | min length 1, max length 200 | What a rule charges it for, unique to it, like late_cancel:&lt;booking&gt; |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"waiting"`, `"taken"`, `"ordered"`, `"removed"` | yes |   | waiting for the next payment, or ordered: an order to pay by itself |
| `orderId` | string or null | yes |   |   |

## charge.remove

Take an amount off someone's next payment before it is taken. Once it is on a payment it can't be: refund that payment's order instead.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `reason` | string |   | min length 1, max length 300, default `"Taken off by staff"` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## charge.sweep

The host's hourly step for amounts whose plan has ended: each moves to the person's next payment, or becomes an order to pay. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | number | yes |   |   |
