---
title: "giftCard.* operations"
description: "The core operations named giftCard.*"
sidebar:
  label: "giftCard"
editUrl: false
---

## giftCard.add

Add what is left on a gift card to someone's credit, by its code: a signed-in customer's own, or a child's they act for (forPersonId); staff name the person. A card is added once. It keeps the date it had to run out. A code that doesn't work has one answer, rule gift_code_not_valid, whatever the reason. Returns what was added.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes | min length 1, max length 60 | The code from the gift card's email. Capitals, spaces and dashes don't matter. |
| `forPersonId` | string |   | min length 1, max length 64 | Staff: whose credit. A customer: a child they act for |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `amount` | number | yes |   |   |
| `currency` | string | yes |   |   |

## giftCard.buy

Start an order for a gift card: one of the amounts sold here, who it is for, their email address, an optional message, and the day it is sent (today when left out). Pay for it with order.checkout; the card is emailed to them on its day once it is paid. A discount never applies, and credit cannot pay for one. A guest gives their own email address and gets a token, shown once; staff give the buyer's. Returns the order's id and total.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `amount` | integer | yes | &gt; 0, ≤ 9007199254740991 | One of giftCard.forSale's amounts |
| `toName` | string | yes | min length 1, max length 100 | Who it is for |
| `toEmail` | string | yes | min length 3, max length 320 | Where it is sent |
| `fromName` | string | yes | min length 1, max length 100 | Who it is from, as the email says it |
| `message` | string |   | max length 500 | A message for them |
| `sendOn` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The day it is sent, in the business's time zone. Left out: today |
| `email` | string |   | max length 320 | The buyer's address: for a guest or staff; a signed-in customer passes none |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `orderId` | string | yes |   |   |
| `total` | number | yes |   |   |
| `currency` | string | yes |   |   |
| `sendOn` | string | yes |   |   |
| `token` | string or null | yes |   | A guest's key to the order. Null for everyone else |

## giftCard.forSale

Whether gift cards are sold here, and for what amounts (in the currency's minor unit), and how many years one lasts. No amounts: they are not sold. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `amounts` | array of number | yes |   |   |
| `years` | number | yes |   |   |
| `maxDaysAhead` | number | yes |   | How many days ahead one may be sent |

## giftCard.list

The gift cards people have bought, newest first: who each is for, the day it is sent, whether its email went, and what is left on it. Never its code: only the email has it. Pass orderId for one order's. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `orderId` | string |   | min length 1, max length 64 |   |
| `cursor` | string |   | max length 100 | nextCursor from the page before |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].orderId` | string | yes |   |   |
| `items[].amount` | number | yes |   |   |
| `items[].left` | number | yes |   | What is still on the card; nothing once it is added to credit |
| `items[].currency` | string | yes |   |   |
| `items[].toName` | string or null | yes |   |   |
| `items[].toEmail` | string or null | yes |   |   |
| `items[].fromName` | string or null | yes |   |   |
| `items[].sendOn` | string | yes |   |   |
| `items[].sentAt` | string or null | yes |   |   |
| `items[].state` | `"unpaid"`, `"live"`, `"void"` | yes |   |   |
| `items[].mail` | `"none"`, `"queued"`, `"sending"`, `"sent"`, `"failed"`, `"cancelled"` | yes |   |   |
| `items[].useBy` | string or null | yes |   | The last day it can be used (YYYY-MM-DD) |
| `items[].createdAt` | string | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

## giftCard.resend

Send a gift card's email again, to the same address or a corrected one: a new code is made and the ones before stop working. Refused once nothing is left on the card. A person only. It goes within a minute, whatever day it was to be sent. Another address waits in the Approvals inbox for an admin, unless an admin asks: whoever gets the email can spend the card.

|  |  |
| --- | --- |
| Permission | `orders:discount` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | reviewed by a person when its own rule says so for the input (`reviewWhen`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `toEmail` | string |   | min length 3, max length 320 | A corrected address |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `toEmail` | string | yes |   |   |
| `newAddress` | boolean | yes |   | Whether it went to another address than before |
