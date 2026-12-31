---
title: "credit.* operations"
description: "The core operations named credit.*"
sidebar:
  label: "credit"
editUrl: false
---

## credit.get

The credit a person has with the business: what there is to spend, what is kept for an order not paid yet, the next amount to run out, and what went in and out, newest first, with who did it and why. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `balance` | number | yes |   | What there is to spend, in minor units |
| `held` | number | yes |   | Kept for an order that is not paid yet, in minor units |
| `nextExpiry` | object or null | yes |   | The next amount to run out, and the last day it can be used (YYYY-MM-DD) |
| `nextExpiry.amount` | number | yes |   |   |
| `nextExpiry.useBy` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `history` | array of object | yes |   |   |
| `history[].id` | string | yes |   |   |
| `history[].at` | string | yes |   |   |
| `history[].amount` | number | yes |   | Minor units: positive in, negative out |
| `history[].words` | string | yes |   | What happened, in plain words |
| `history[].useBy` | string or null | yes |   | The last day an amount put in can be used (YYYY-MM-DD) |
| `history[].orderId` | string or null | yes |   |   |
| `history[].byName` | string or null | yes |   | The member of staff who did it |
| `history[].why` | string or null | yes |   | Why, in their words. The person never sees it. |

## credit.give

Give a person credit to spend with the business, with a reason: a goodwill gift, a prize, a voucher they handed in. A member of staff gives up to the limit in the payment settings in 30 days, all their gifts together; over it the credit waits in the Approvals inbox for an admin. An AI's request always waits. Money back for something they bought is order.refund or order.refundAsCredit instead. Returns their credit.

|  |  |
| --- | --- |
| Permission | `orders:discount` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`); reviewed by a person when its own rule says so for the input (`reviewWhen`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person |
| `amount` | integer | yes | ≥ 1, ≤ 100000000 | How much, in the currency's minor unit (cents) |
| `why` | string | yes | min length 1, max length 500 | Why, for staff. The person never sees it. |
| `runsOutOn` | string or null |   |   | The last day it can be used (YYYY-MM-DD). Null: it does not run out. Left out: as the payment settings say. |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `balance` | number | yes |   | What there is to spend, in minor units |
| `held` | number | yes |   | Kept for an order that is not paid yet, in minor units |
| `nextExpiry` | object or null | yes |   | The next amount to run out, and the last day it can be used (YYYY-MM-DD) |
| `nextExpiry.amount` | number | yes |   |   |
| `nextExpiry.useBy` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `history` | array of object | yes |   |   |
| `history[].id` | string | yes |   |   |
| `history[].at` | string | yes |   |   |
| `history[].amount` | number | yes |   | Minor units: positive in, negative out |
| `history[].words` | string | yes |   | What happened, in plain words |
| `history[].useBy` | string or null | yes |   | The last day an amount put in can be used (YYYY-MM-DD) |
| `history[].orderId` | string or null | yes |   |   |
| `history[].byName` | string or null | yes |   | The member of staff who did it |
| `history[].why` | string or null | yes |   | Why, in their words. The person never sees it. |

## credit.giveForTool

Give a person credit from a pack's tool that a member of staff pressed themselves, such as a challenge's prize. It is that person's gift, as credit.give would be: they need the same permission, it counts towards the same limit in 30 days, and over it the credit waits in the Approvals inbox for an admin. Refused to an AI, an automation and a tool nobody pressed. Returns the person's credit.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `extension` |
| Also | reviewed by a person when its own rule says so for the input (`reviewWhen`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person |
| `amount` | integer | yes | ≥ 1, ≤ 100000000 | How much, in the currency's minor unit (cents) |
| `why` | string | yes | min length 1, max length 500 | Why, for staff. The person never sees it. |
| `runsOutOn` | string or null |   |   | The last day it can be used (YYYY-MM-DD). Null: it does not run out. Left out: as the payment settings say. |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `balance` | number | yes |   | What there is to spend, in minor units |
| `held` | number | yes |   | Kept for an order that is not paid yet, in minor units |
| `nextExpiry` | object or null | yes |   | The next amount to run out, and the last day it can be used (YYYY-MM-DD) |
| `nextExpiry.amount` | number | yes |   |   |
| `nextExpiry.useBy` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `history` | array of object | yes |   |   |
| `history[].id` | string | yes |   |   |
| `history[].at` | string | yes |   |   |
| `history[].amount` | number | yes |   | Minor units: positive in, negative out |
| `history[].words` | string | yes |   | What happened, in plain words |
| `history[].useBy` | string or null | yes |   | The last day an amount put in can be used (YYYY-MM-DD) |
| `history[].orderId` | string or null | yes |   |   |
| `history[].byName` | string or null | yes |   | The member of staff who did it |
| `history[].why` | string or null | yes |   | Why, in their words. The person never sees it. |

## credit.mine

Your own credit with the business, as a signed-in customer, and that of each child you act for: what there is to spend, what is kept for an order not paid yet, the next amount to run out, and what went in and out in plain words. What it would pay of an order is order.toPay. Never anyone else's. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | Null: nothing is sold here yet, so there is none |
| `people` | array of object | yes |   |   |
| `people[].balance` | number | yes |   | What there is to spend, in minor units |
| `people[].held` | number | yes |   | Kept for an order that is not paid yet, in minor units |
| `people[].nextExpiry` | object or null | yes |   | The next amount to run out, and the last day it can be used (YYYY-MM-DD) |
| `people[].nextExpiry.amount` | number | yes |   |   |
| `people[].nextExpiry.useBy` | string | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].self` | boolean | yes |   | You; otherwise a child you act for |
| `people[].history` | array of object | yes |   | Newest first |
| `people[].history[].id` | string | yes |   |   |
| `people[].history[].at` | string | yes |   |   |
| `people[].history[].amount` | number | yes |   | Minor units: positive in, negative out |
| `people[].history[].words` | string | yes |   | What happened, in plain words |
| `people[].history[].useBy` | string or null | yes |   | The last day an amount put in can be used (YYYY-MM-DD) |
| `giftCards` | boolean | yes |   | Whether there are gift cards whose code could be added |

## credit.report

What the business owes in credit and gift cards today, and what happened to them between two days: given or sold, used, given back, taken back and run out. No names. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `finance:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | First day (default: 30 days ago) |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Last day (default: today) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `from` | string | yes |   |   |
| `to` | string | yes |   |   |
| `owed` | object | yes |   |   |
| `owed.credit` | number | yes |   | What people have to spend, and what is kept for open orders |
| `owed.giftCards` | number | yes |   | What is left on gift cards nobody has added to their credit |
| `owed.people` | number | yes |   | How many people have credit |
| `during` | object | yes |   |   |
| `during.given` | number | yes |   | Given by staff |
| `during.sold` | number | yes |   | Gift cards paid for |
| `during.refunded` | number | yes |   | Put back by refunds |
| `during.used` | number | yes |   |   |
| `during.takenBack` | number | yes |   | Taken back by staff, or left on a gift card that was refunded or a person erased |
| `during.ranOut` | number | yes |   |   |

## credit.sweep

Platform use only (the minute cron): take off credit and gift cards that have run out, and give back what was kept for a payment page nobody paid.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ranOut` | number | yes |   |   |
| `released` | number | yes |   |   |

## credit.takeBack

Take credit back from a person, with a reason: it was given by mistake, or to the wrong person. At most what they have; credit kept for an order not paid yet is not touched. An AI's request always waits for a person. Returns their credit.

|  |  |
| --- | --- |
| Permission | `orders:discount` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person |
| `amount` | integer | yes | ≥ 1, ≤ 100000000 | How much, in the currency's minor unit (cents) |
| `why` | string | yes | min length 1, max length 500 | Why, for staff. The person never sees it. |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `balance` | number | yes |   | What there is to spend, in minor units |
| `held` | number | yes |   | Kept for an order that is not paid yet, in minor units |
| `nextExpiry` | object or null | yes |   | The next amount to run out, and the last day it can be used (YYYY-MM-DD) |
| `nextExpiry.amount` | number | yes |   |   |
| `nextExpiry.useBy` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `history` | array of object | yes |   |   |
| `history[].id` | string | yes |   |   |
| `history[].at` | string | yes |   |   |
| `history[].amount` | number | yes |   | Minor units: positive in, negative out |
| `history[].words` | string | yes |   | What happened, in plain words |
| `history[].useBy` | string or null | yes |   | The last day an amount put in can be used (YYYY-MM-DD) |
| `history[].orderId` | string or null | yes |   |   |
| `history[].byName` | string or null | yes |   | The member of staff who did it |
| `history[].why` | string or null | yes |   | Why, in their words. The person never sees it. |
