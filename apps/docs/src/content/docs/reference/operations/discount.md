---
title: "discount.* operations"
description: "The core operations named discount.*"
sidebar:
  label: "discount"
editUrl: false
---

## discount.check

Check a promo code against a basket before an order is started: whether it applies to these lines for this caller, and what it would take off each. Nothing is held: the code's uses are kept only once an order is started (order.start, order.applyCode). A code that does not apply gets one answer, whatever the reason (unknown, ended, used up, not for this buyer, not for these items): valid false and the same message. `better` says that a price applying by itself (a membership's) takes more off, so the code would not be the order's deal. A guest is nobody proved: a code for membership holders, new customers or one per person is not valid for them. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |
| `lines` | array of object | yes | at least 1, at most 50 | What is in the basket. There is no price here: the host reads it from each record. |
| `lines[].object` | string | yes | min length 1, max length 80 | The object of the record to buy |
| `lines[].id` | string | yes | min length 1, max length 64 | The record to buy |
| `lines[].quantity` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `lines[].priceId` | string |   | min length 1, max length 64 | A plan's price that is paid once, upfront: the plan's record is the line, one of it. What a subscription to the plan gives is given from the payment until the price's length is over. Any other plan is subscribed to (subscription.start) |
| `lines[].amount` | integer |   | ≥ 0, ≤ 9007199254740991 | What the buyer pays for each, in the minor unit, for a thing sold for what they like to pay: at least its least. Refused on anything with a set price |
| `lines[].gift` | integer |   | ≥ 1, ≤ 9007199254740991 | What they give on top to the thing's cause, in the minor unit: a line of its own |
| `lines[].people` | array of object |   | at least 1, at most 1000 | Who is coming, for a thing booked by name (an event's ticket): {} is the buyer, { personId } a child of theirs, { name, email? } a guest. One place each, so `quantity` is not needed. Left out, the first is the buyer's and the rest are guests with no name |
| `lines[].people[].personId` | string |   | min length 1, max length 64 | A child linked to the buyer. Left out with no name: the buyer |
| `lines[].people[].name` | string |   | min length 1, max length 80 | A guest's name |
| `lines[].people[].email` | string |   | max length 320 | The guest's address, which their own link is sent to |
| `lines[].firstDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The first day of a pass whose buyer picks it (YYYY-MM-DD): from today, up to as many days ahead as the pass allows. Left out: today |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `valid` | boolean | yes |   |   |
| `message` | string or null | yes |   | Why not, the same words for every reason |
| `title` | string or null | yes |   | The discount's name, when valid |
| `amount` | number | yes |   | What the code takes off these lines; 0 when not valid |
| `lines` | array of object | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].discount` | number | yes |   | What it takes off this line |
| `better` | boolean | yes |   | A price that applies by itself takes more off: that would be the deal instead |
| `reason` | string |   |   | Staff only: why it does not apply |

## discount.onSale

What the offers that apply by themselves take off things on sale, for a list of them: the usual price and the price with the one offer that is best for this person, and for a plan how many first payments it is on (null: every payment). Only things with an offer are answered. A visitor is told of offers for anyone. A signed-in customer asks for themselves or someone they act for; staff name a person. What a purchase comes to is order.quote's and subscription.quote's. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | What is sold, e.g. memberships.plan |
| `ids` | array of string | yes | at least 1, at most 100 |   |
| `personId` | string |   | min length 1, max length 64 | Who it is for (per_…) |
| `location` | string |   | min length 1, max length 64 | The home location to price them at; left out, the person's own, else the main one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].priceId` | string or null | yes |   | The plan's price it is on; null: its own price |
| `items[].title` | string | yes |   | The offer |
| `items[].usual` | number | yes |   |   |
| `items[].amount` | number | yes |   | With the offer; 0: free, for so many payments |
| `items[].payments` | number or null | yes |   | Of a plan's first payments; null: every one |
| `items[].gift` | string or null | yes |   | What is given free with it |
