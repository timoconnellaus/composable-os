---
title: "owing.* operations"
description: "The core operations named owing.*"
sidebar:
  label: "owing"
editUrl: false
---

## owing.get

What someone owes now, and their next payments with every amount that waits for each, so nothing on a payment is a surprise. A signed-in customer reads their own; staff with subscriptions:manage give personId. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Staff only; left out: yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `owed` | array of object | yes |   |   |
| `owed[].kind` | `"payment"`, `"order"`, `"subscription"` | yes |   | A subscription's payment that failed, an order past its date, or an older failure |
| `owed[].id` | string | yes |   |   |
| `owed[].title` | string | yes |   |   |
| `owed[].amount` | number | yes |   | In minor units |
| `owed[].currency` | string | yes |   |   |
| `owed[].since` | string | yes |   |   |
| `owed[].attempts` | number or null | yes |   | How often the card was tried |
| `owed[].nextAttemptAt` | string or null | yes |   | When the card is tried again by itself |
| `owed[].payUrl` | string or null | yes |   | The provider's page to pay it on, with any card; null for an order |
| `total` | array of object | yes |   | What is owed in all, for each currency |
| `total[].currency` | string | yes |   |   |
| `total[].amount` | number | yes |   | In minor units |
| `next` | array of object | yes |   |   |
| `next[].subscriptionId` | string | yes |   |   |
| `next[].title` | string | yes |   |   |
| `next[].at` | string | yes |   |   |
| `next[].currency` | string | yes |   |   |
| `next[].plan` | number | yes |   | The plan's price, in minor units; 0 when it ends then |
| `next[].charges` | array of object | yes |   |   |
| `next[].charges[].id` | string or null | yes |   | Null: a pause's fee, worked out on the day they are back (subscription.pausing) |
| `next[].charges[].title` | string | yes |   |   |
| `next[].charges[].amount` | number | yes |   | In minor units |
| `next[].total` | number | yes |   |   |

## owing.list

Everyone who owes money, the longest owed first: how much, since when, how often their card was tried, and the last message sent about it. Read-only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].total` | array of object | yes |   |   |
| `people[].total[].currency` | string | yes |   |   |
| `people[].total[].amount` | number | yes |   | In minor units |
| `people[].since` | string | yes |   |   |
| `people[].attempts` | number | yes |   | How often a card was tried, for all of it |
| `people[].nextAttemptAt` | string or null | yes |   |   |
| `people[].messagedAt` | string or null | yes |   | When they were last sent an email about it |
| `people[].canMessage` | boolean | yes |   | The host holds an email address for them |
| `people[].owed` | array of object | yes |   |   |
| `people[].owed[].kind` | `"payment"`, `"order"`, `"subscription"` | yes |   | A subscription's payment that failed, an order past its date, or an older failure |
| `people[].owed[].id` | string | yes |   |   |
| `people[].owed[].title` | string | yes |   |   |
| `people[].owed[].amount` | number | yes |   | In minor units |
| `people[].owed[].currency` | string | yes |   |   |
| `people[].owed[].since` | string | yes |   |   |
| `people[].owed[].attempts` | number or null | yes |   | How often the card was tried |
| `people[].owed[].nextAttemptAt` | string or null | yes |   | When the card is tried again by itself |
| `people[].owed[].payUrl` | string or null | yes |   | The provider's page to pay it on, with any card; null for an order |
| `total` | array of object | yes |   |   |
| `total[].currency` | string | yes |   |   |
| `total[].amount` | number | yes |   | In minor units |

## owing.message

The words of a message to someone who owes money, to start from and change. Read-only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `to` | string or null | yes |   | The address it would go to; null: none is held |
| `words` | string or null | yes |   | Null when nothing is owed any more |
| `link` | boolean | yes |   | A link to pay is added after the words |

## owing.send

Email someone who owes money, in your own words. A link to pay a failed payment is added after them. It goes within a minute, and not at all if they pay first.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `words` | string | yes | min length 1, max length 2000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## owing.settings.get

What happens when a payment fails: the fee added to the next payment, and after how many days staff are told. When it stops bookings is person.hold.settings.get. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `failedFee` | number or null | yes |   | Added to someone's next payment when one fails, in minor units; null: no fee |
| `tellStaffDays` | number or null | yes |   | Staff are told once money has been owed this many days; null: they are not |

## owing.settings.update

Set the fee added to someone's next payment when one fails (null for none), and after how many days owed staff are told (null for never). A fee is for payments that fail from now on. Admins only, and only a human can call it.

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
| `failedFee` | integer or null |   |   |   |
| `tellStaffDays` | integer or null |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `failedFee` | number or null | yes |   | Added to someone's next payment when one fails, in minor units; null: no fee |
| `tellStaffDays` | number or null | yes |   | Staff are told once money has been owed this many days; null: they are not |

## owing.writeOff

Stop asking for a payment that failed, with a reason: nothing is owed for it any more, so it stops nobody booking. The payment provider may still try the card until the plan ends there; if it is paid it is recorded as usual. An order is cancelled with order.cancel instead.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The failed payment, from owing.get or owing.list |
| `reason` | string | yes | min length 1, max length 300 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
