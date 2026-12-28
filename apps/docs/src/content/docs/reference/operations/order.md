---
title: "order.* operations"
description: "The core operations named order.*"
sidebar:
  label: "order"
editUrl: false
---

## order.adjust

Give a discount on a pending order whose payment page has not opened: a percentage or an amount, off one line or the whole order, with a reason. Within the limit an admin set it applies at once and the order's total drops; above it, the discount waits in the Approvals inbox for an admin, and the order cannot be paid until it is decided. An AI's request always waits. A discount cannot take an order to nothing. Returns the order.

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
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `lineId` | string |   | min length 1, max length 64 | The line to take it off (orl_…). Left out: the whole order, spread over its lines |
| `percent` | number |   | &gt; 0, ≤ 100 | A percentage off what is left to pay, rounded down on each line. Or pass amount |
| `amount` | integer |   | ≥ 1, ≤ 100000000 | An amount off, in the currency's minor unit (cents). Or pass percent |
| `reason` | string | yes | min length 1, max length 500 | Why: shown to staff on the order |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.applyCode

Put a promo code on a pending order whose payment page has not opened. The host works out what it takes off from the discount it names, for the order's own buyer and lines: the better for the buyer of the code and any price that applies by itself (a membership's) is the deal, and only one deal is on an order (a staff discount may be added on top). A code that does not apply is refused with one answer, rule code_not_valid, whatever the reason (unknown, ended, used up, not for this buyer or these items), and nothing changes. A code never makes an order free. A signed-in customer changes their own orders; a guest passes the order's token. Returns the order, its deal and whether the code is it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |
| `code` | string | yes | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |

## order.applyGiftCard

Use a gift card's code on an order nothing has been paid on: what is on the card is kept for the order, up to what it costs, and order.checkout then asks for the rest. The money leaves the card when the order is paid, and goes back if it is not. A code that doesn't work has one answer, rule gift_code_not_valid, whatever the reason. Never for a plan or another gift card. A guest passes the order's token. Returns the order, with `giftCard`.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |
| `code` | string | yes | min length 1, max length 60 | The code from the gift card's email |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.applyPaymentEvent

Platform use only: apply a payment or refund event the payments gatekeeper verified and the host stored. Takes only the event's key: the event itself is read from what the host stored, so nothing passed here can describe a payment. Applying an event twice changes nothing. Run by the host's payments adapter and the minute cron.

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
| `provider` | string | yes | min length 1, max length 40 |   |
| `eventId` | string | yes | min length 1, max length 200 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `outcome` | string | yes |   |   |
| `orderId` | string or null | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` or null | yes |   |   |
| `confirmation` | object or null | yes |   |   |
| `confirmation.orderId` | string | yes |   |   |
| `confirmation.token` | string | yes |   |   |

## order.cancel

Cancel an order. A signed-in customer can cancel their own order while nothing has been paid on it. Staff can also cancel an order that is part paid (a deposit was paid): that gives up its places, and refunding what was paid is a separate step. A paid order is refunded, not cancelled. Returns the order.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.chargeSavedCard

Charge the signed-in customer's saved card for the payment order.payInApp just prepared, for the `amount` they were shown; refused when it is another (rule price_changed). At most one charge however often it is asked. `declined`: nothing was taken, pay with another card. `paid` and `pending` are the provider's word: order.inAppState says when the host has it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `amount` | integer | yes | &gt; 0, ≤ 9007199254740991 | What they were shown, in minor units |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"paid"`, `"declined"`, `"pending"` | yes |   |   |

## order.checkout

Open the payment provider's own page to pay for an order, and get its address to send the buyer to. The host says what is charged: the whole price or the deposit for an order with nothing paid (no amount may be given), or, for a part-paid order, the balance or a part of it of at least the set minimum (`amount`, in the currency's minor unit). The buyer comes back to `returnUrl`, which must be on one of the deployment's listed sites; coming back does not mark anything paid. Only the provider's confirmation does. The buyer's credit, and any gift card on the order, is used first and the page asks for the rest; when they cover everything the order is paid at once and no page opens. Never for a plan. A guest passes the order's token; a signed-in customer pays their own orders.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |
| `returnUrl` | string | yes | min length 1, max length 2000 | Where the buyer comes back to |
| `amount` | integer |   | &gt; 0, ≤ 9007199254740991 | Part-paid orders only: how much to pay towards the balance, in minor units |
| `credit` | boolean |   |   | Whether the buyer's credit is used first. A signed-in customer's is unless false ("Don't use my credit"); staff's call uses the person's only when true, and needs the permission to record payments |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   | The provider's payment page |
| `amount` | number | yes |   |   |
| `currency` | string | yes |   |   |
| `kind` | `"full"`, `"deposit"`, `"balance"`, `"part"` | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `credit` | number | yes |   | What credit or a gift card pays of it. When `amount` is 0 it paid for everything: the order is paid, and `url` is `returnUrl` |

## order.delivery.get

How one order's goods get to the buyer: the delivery option chosen, its kind (post, collect, or here: taken now in person), whether the order is online or in person, and for a post delivery the address. One order at a time: addresses are in no list, view, export or search. Staff read any order's (each read is on record in the audit log); a signed-in customer their own; a guest with the order's token. An order without goods has none (not found). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `orderId` | string | yes |   |   |
| `channel` | `"online"`, `"in_person"` or null | yes |   |   |
| `kind` | `"post"`, `"collect"`, `"here"` | yes |   |   |
| `lineId` | string | yes |   | The order's delivery line |
| `option` | object | yes |   |   |
| `option.object` | string | yes |   |   |
| `option.recordId` | string | yes |   |   |
| `option.title` | string | yes |   |   |
| `address` | object or null | yes |   | A post delivery's; null otherwise |
| `address.name` | string | yes |   |   |
| `address.line1` | string | yes |   |   |
| `address.line2` | string or null | yes |   |   |
| `address.city` | string or null | yes |   |   |
| `address.region` | string or null | yes |   |   |
| `address.postcode` | string or null | yes |   |   |
| `address.country` | string | yes |   |   |
| `erased` | boolean | yes |   | The buyer's erase removed the address |

## order.expireDue

Platform use only: expire pending orders whose time to pay has run out (the minute cron). Their held places go back. Part-paid orders never expire. Returns the orders expired.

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
| `limit` | integer |   | ≥ 1, ≤ 50, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `expired` | array of string | yes |   |   |

## order.extendBalanceDue

Give a part-paid order (a deposit was paid) more time: set the date its balance is due. The new date must be in the future. Nothing else changes: the order keeps its places, and the buyer pays the rest from their order link. Returns the order.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `balanceDueAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When the balance is now due (ISO 8601, with a time zone) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.get

Get one order with its lines: its state, amounts (in the currency's minor unit), what has been paid, the balance and when it is due. A signed-in customer gets their own orders only; anyone else's is not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.guestLink

A guest's own link, where they read and sign what the business asks of them: for whoever booked their place, and staff. A guest with an address is emailed it again, and it is not shown; for one without, the link is returned to pass on, and any given before stops working.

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
| `id` | string | yes | min length 1, max length 64 | The place (opn_…), from order.people |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string or null | yes |   | The link to pass on; null when it was emailed |
| `emailed` | boolean | yes |   |   |

## order.honourLate

Keep a payment that arrived after the order expired: the order becomes paid (part paid for a late deposit). When what it bought has limited places they are taken again, and this is refused when they have gone: refund the payment instead. A person with the refund permission decides, not an AI assistant. Returns the order.

|  |  |
| --- | --- |
| Permission | `orders:refund` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.inApp

Whether the signed-in customer can pay in the phone app here, and the card they already have with the business (its brand and last four digits), or null. Only a card they gave when they started a plan: nothing is ever saved without being asked. With `of`, also what one would cost them (a class they have not booked). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | object |   |   | What they would pay for: { object, values } as they would make it |
| `of.object` | string | yes | min length 1, max length 80 |   |
| `of.values` | map of any | yes |   |   |
| `of.personId` | string |   | min length 1, max length 64 | Who for; left out, themselves |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   | The business takes cards in the app now |
| `price` | number or null | yes |   | With `of`: what one costs in the app, in the minor unit; null: not sold in it |
| `currency` | string or null | yes |   |   |
| `card` | object or null | yes |   |   |
| `card.brand` | string | yes |   | The brand, lower case: visa, mastercard |
| `card.last4` | string | yes |   |   |

## order.inAppState

How the signed-in customer's own order stands after they were on its payment page: `to_pay` (nothing paid, still held until `expiresAt`), `paying` (the payment provider has it and the host is waiting to hear), `paid`, or `gone` (its time ran out, or it was given up). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"to_pay"`, `"paying"`, `"paid"`, `"gone"` | yes |   |   |
| `expiresAt` | string or null | yes |   |   |

## order.letGo

Give up the signed-in customer's own unpaid order and the place it holds, because they picked something else. Its payment page is closed first. Refused when a payment is going through (rule being_paid). Nothing happens when it is over already.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human`, `extension` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## order.list

A page of orders, newest first unless sorted otherwise, without their lines (order.get has them). Filter and sort on an order's fields: state, total, paid, balance, pay, personId, email, createdAt, balanceDueAt, location. Amounts are in the currency's minor unit. Pass nextCursor back as cursor for the next page. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filter` | any |   |   |   |
| `sort` | object |   |   |   |
| `sort.field` | string | yes | min length 1, max length 64 |   |
| `sort.direction` | `"asc"`, `"desc"` |   | default `"asc"` |   |
| `cursor` | string |   | max length 1000 |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].total` | number | yes |   |   |
| `items[].paid` | number | yes |   |   |
| `items[].balance` | number | yes |   |   |
| `items[].refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `items[].pay` | `"full"`, `"deposit"` | yes |   |   |
| `items[].deposit` | number or null | yes |   |   |
| `items[].balanceDueAt` | string or null | yes |   |   |
| `items[].expiresAt` | string or null | yes |   |   |
| `items[].paidAt` | string or null | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `items[].taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `items[].taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `items[].taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `items[].discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `items[].adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `items[].adjustments[].id` | string | yes |   |   |
| `items[].adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `items[].adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `items[].adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `items[].adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `items[].adjustments[].reason` | string or null | yes |   |   |
| `items[].adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `items[].adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `items[].adjustments[].createdAt` | string | yes |   |   |
| `items[].giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `items[].personId` | string or null |   |   |   |
| `items[].email` | string or null |   |   |   |
| `items[].placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `nextCursor` | string or null | yes |   |   |

## order.onPlan

Tool-only (a pack's tool that works a price out itself): whether somebody is on a plan now, as the price for people on a plan asks. `object` and `id` name the record whose `memberPlans` says which plans; none named is any plan. A signed-in customer asks for themselves or someone they act for; staff name a person; a visitor is on none. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Left out: the caller |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |

## order.overdue

List part-paid orders whose balance is past its due date, and invoices' orders past the invoice's due date, oldest first. Nothing happens to them by itself: extend the date (order.extendBalanceDue), cancel (order.cancel), or the buyer pays; an invoice's is credited or paid on the invoice. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].total` | number | yes |   |   |
| `items[].paid` | number | yes |   |   |
| `items[].balance` | number | yes |   |   |
| `items[].refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `items[].pay` | `"full"`, `"deposit"` | yes |   |   |
| `items[].deposit` | number or null | yes |   |   |
| `items[].balanceDueAt` | string or null | yes |   |   |
| `items[].expiresAt` | string or null | yes |   |   |
| `items[].paidAt` | string or null | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `items[].taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `items[].taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `items[].taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `items[].discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `items[].adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `items[].adjustments[].id` | string | yes |   |   |
| `items[].adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `items[].adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `items[].adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `items[].adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `items[].adjustments[].reason` | string or null | yes |   |   |
| `items[].adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `items[].adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `items[].adjustments[].createdAt` | string | yes |   |   |
| `items[].giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `items[].personId` | string or null |   |   |   |
| `items[].email` | string or null |   |   |   |
| `items[].placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.paidLate

List payments that arrived after their order had closed (expired or cancelled), oldest first, that staff have not decided on: honour one (order.honourLate) or refund it (order.refund). Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].orderId` | string | yes |   |   |
| `items[].provider` | string | yes |   |   |
| `items[].eventId` | string | yes |   |   |
| `items[].amount` | number | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].receivedAt` | string | yes |   |   |
| `items[].orderState` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `items[].orderTotal` | number | yes |   |   |

## order.payInApp

Pay the signed-in customer's own unpaid order from the phone app. Answers what to do next: `page`, open `url` (the payment provider's own page) in the app's browser sheet; `card`, call order.chargeSavedCard for the card they already have (asked for with `savedCard`); `paying`, an earlier payment is going through; `paid`, nothing is left to pay (credit covered it, or it was paid). Any page opened for the order before is closed first, so it is never paid twice. Refused for anything used online (rule online_only), when the time to pay is over (rule hold_gone), and while paying in the app is off. Closing the sheet tells the host nothing: ask order.inAppState.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `savedCard` | boolean |   | default `false` | Use the card order.inApp gave |
| `credit` | boolean |   | default `true` | Whether their credit is used first |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `next` | `"page"`, `"card"`, `"paying"`, `"paid"` | yes |   |   |
| `url` | string or null | yes |   |   |
| `amount` | number | yes |   | What the card pays, in the currency's minor unit |
| `currency` | string | yes |   |   |
| `credit` | number | yes |   | What their credit or a gift card pays of it |
| `expiresAt` | string or null | yes |   | Until when it can be paid |

## order.payments

An order's money in detail, for staff: each checkout opened, each payment (the provider's, applied, late or not matching; or one a person recorded, and its reversal) and each refund (asked for or confirmed), with what can still be refunded per payment. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `checkouts` | array of object | yes |   |   |
| `checkouts[].provider` | string | yes |   |   |
| `checkouts[].ref` | string | yes |   |   |
| `checkouts[].amount` | number | yes |   |   |
| `checkouts[].kind` | string | yes |   |   |
| `checkouts[].createdAt` | string | yes |   |   |
| `checkouts[].taxed` | boolean | yes |   | Whether tax was asked of the provider for this payment |
| `payments` | array of object | yes |   |   |
| `payments[].provider` | string | yes |   |   |
| `payments[].eventId` | string | yes |   |   |
| `payments[].amount` | number | yes |   |   |
| `payments[].currency` | string | yes |   |   |
| `payments[].outcome` | string | yes |   |   |
| `payments[].paymentRef` | string or null | yes |   |   |
| `payments[].resolved` | string or null | yes |   |   |
| `payments[].receivedAt` | string | yes |   |   |
| `payments[].taxAmount` | number or null | yes |   | The provider's tax on it; null: not taxed |
| `payments[].taxCountry` | string or null | yes |   |   |
| `payments[].method` | string | yes |   | provider (the payment page), recorded (taken another way by a person) or stored_value (credit or a gift card) |
| `payments[].recordedKind` | string or null | yes |   | A recorded one: transfer, cash, … |
| `payments[].recordedBy` | string or null | yes |   | A recorded one: who received it |
| `payments[].receivedOn` | string or null | yes |   |   |
| `payments[].reference` | string or null | yes |   |   |
| `payments[].reverses` | string or null | yes |   | A reversal: the payment it takes back off (its amount is negative) |
| `payments[].reason` | string or null | yes |   | A reversal's reason |
| `refunds` | array of object | yes |   |   |
| `refunds[].id` | string | yes |   |   |
| `refunds[].amount` | number | yes |   |   |
| `refunds[].status` | string | yes |   |   |
| `refunds[].paymentRef` | string or null | yes |   |   |
| `refunds[].reason` | string or null | yes |   |   |
| `refunds[].pendingActionId` | string or null | yes |   |   |
| `refunds[].createdAt` | string | yes |   |   |
| `refunds[].confirmedAt` | string or null | yes |   |   |
| `refunds[].taxAmount` | number or null | yes |   | The tax it gave back, when the provider said; null: not said |
| `refunds[].method` | string | yes |   | provider, recorded (paid back by a person) or stored_value (put on credit) |
| `refunds[].recordedKind` | string or null | yes |   |   |
| `refundable` | array of object | yes |   |   |
| `refundable[].paymentRef` | string | yes |   |   |
| `refundable[].method` | string | yes |   |   |
| `refundable[].paid` | number | yes |   |   |
| `refundable[].refundable` | number | yes |   |   |

## order.people

Who is coming on the places somebody booked by name: themselves, their children and the guests they bring, for one order or for one thing (an event). A signed-in customer sees the places they booked; staff see everybody's. Places given up are left out. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `orderId` | string |   | min length 1, max length 64 | The order (ord_…) |
| `of` | object |   |   | What the places are at: an event |
| `of.object` | string | yes | min length 1, max length 80 |   |
| `of.id` | string | yes | min length 1, max length 64 | The record |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].id` | string | yes |   |   |
| `people[].orderId` | string | yes |   |   |
| `people[].kind` | `"self"`, `"child"`, `"guest"` | yes |   |   |
| `people[].personId` | string or null | yes |   | Null to the buyer for a guest: whose it is is theirs |
| `people[].name` | string or null | yes |   | Null: a guest nobody named |
| `people[].state` | `"held"`, `"going"` | yes |   | held: the order is not paid yet |
| `people[].record` | object or null | yes |   | What it gave, once paid: their ticket |
| `people[].record.object` | string | yes |   |   |
| `people[].record.id` | string | yes |   |   |
| `people[].link` | `"none"`, `"to_share"`, `"emailed"`, `"signed"` | yes |   | A guest's own link: to_share, the buyer passes it on (order.guestLink); emailed, it went to their address; signed, they used it to sign |

## order.prices

What things on sale cost, for a list of them: what everybody pays, what people on a plan pay, and what the person asked about would pay for one now, when they may buy it, and what giving it up gives back. A visitor pays what everybody pays. A signed-in customer asks for themselves or someone they act for; staff name a person. Before any offer (discount.onSale); what a purchase comes to is order.quote's. Plans are not answered. Amounts are in the currency's minor unit; 0 is free. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | What is sold, e.g. ticketing.tickettype |
| `ids` | array of string | yes | at least 1, at most 100 |   |
| `personId` | string |   | min length 1, max length 64 | Who it is for (per_…) |
| `location` | string |   | min length 1, max length 64 | The home location to price them at; left out, the person's own |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].price` | integer or null | yes |   | What everybody pays; null: it has no price yet |
| `items[].member` | integer or null | yes |   | What people on a plan pay; null: the same as everybody |
| `items[].somePlans` | boolean | yes |   | Only some plans get the lower price |
| `items[].yours` | integer or null | yes |   | What this person pays for one |
| `items[].opensAt` | string or null | yes |   | When this person may buy it, while that is still to come |
| `items[].over` | boolean | yes |   | It is no longer on sale |
| `items[].pullOut` | array of object or null | yes |   | What giving one up gives back, first step first; null or empty: ask staff |
| `items[].pullOut.gives` | `"money"`, `"credit"`, `"nothing"` | yes |   |   |
| `items[].pullOut.part` | number | yes |   | Of what was paid, as a percent |
| `items[].pullOut.until` | string | yes |   | When this step is over (ISO 8601) |

## order.pullOut

Give one bought place up (a ticket): it is void, its place is free, and the buyer gets back what order.pullOutQuote says. A signed-in customer gives up what they bought, with `expect` what they were shown: refused (rule pull_out_changed) when it is something else by now. Staff may choose what it gives (`give`, the whole price; needs orders:refund), and say it was called off (`calledOff`): then everything goes back, any gift too. Money back is a refund that a person approves; credit is there at once.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `give`, `calledOff`, `reason` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | What is given up: a ticket's object |
| `id` | string | yes | min length 1, max length 64 | The ticket |
| `expect` | object |   |   | What the person was shown |
| `expect.gives` | `"money"`, `"credit"`, `"nothing"` | yes |   | money: back the way it was paid; credit: on the buyer's account; nothing |
| `expect.amount` | integer | yes | ≥ 0, ≤ 9007199254740991 |   |
| `give` | `"money"`, `"credit"`, `"nothing"` |   |   | Staff only: what to give back, whatever the steps say |
| `calledOff` | boolean |   | default `false` | Staff only: the business called it off. A used one is given back too |
| `reason` | string |   | max length 300 | Staff only: why, kept with it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gives` | `"money"`, `"credit"`, `"nothing"` | yes |   | money: back the way it was paid; credit: on the buyer's account; nothing |
| `amount` | number | yes |   | In the minor unit |
| `byHand` | number | yes |   | How much of it a person pays back by hand, since it was not paid by card |

## order.pullOutQuote

What giving one bought place up would give back now (a ticket): its money, credit or nothing, how much, until when, and every step in order. `gives` is null when the buyer can't give it up themselves: `reason` says why. For whoever bought it, and staff. Changes nothing.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | What is given up: a ticket's object |
| `id` | string | yes | min length 1, max length 64 | The ticket |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `orderId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `currency` | string | yes |   |   |
| `paid` | number | yes |   | What this one cost, in the minor unit |
| `gives` | `"money"`, `"credit"`, `"nothing"` or null | yes |   |   |
| `amount` | number | yes |   | What comes back, in the minor unit |
| `until` | string or null | yes |   | When this step is over |
| `steps` | array of object | yes |   |   |
| `steps[].gives` | `"money"`, `"credit"`, `"nothing"` | yes |   | money: back the way it was paid; credit: on the buyer's account; nothing |
| `steps[].part` | number | yes |   |   |
| `steps[].amount` | number | yes |   |   |
| `steps[].until` | string | yes |   |   |
| `startsAt` | string or null | yes |   |   |
| `reason` | `"used"`, `"started"`, `"staff"`, `"deposit"` or null | yes |   | used: it is used or void already; started: it has begun; staff: only staff can; deposit: the order still has a balance to pay |

## order.quote

Price a basket without starting an order: the host's price of each line, the delivery (its postage, nothing when the goods reach the option's free-over amount), the total and what is available, exactly as order.start would charge. Holds nothing and writes nothing: stock is held only once an order is started. Refuses what order.start refuses (not for sale, not sold that way, an address outside the option's countries) and reports, in `problems`, what the buyer still has to do (choose a delivery, give an address) and what is sold out or short; `ready` is true when none is left. Money off is worked out as order.start would: a membership's price by itself, and `code` (the better of the two), without holding a use of it; a code that does not apply is reported as code_not_valid. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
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
| `delivery` | object |   |   | The delivery option chosen, and to post, the address (its country decides whether the option posts there). Left out, the quote says one is needed when there are goods. |
| `delivery.object` | string | yes | min length 1, max length 80 | The delivery option's object |
| `delivery.id` | string | yes | min length 1, max length 64 | The delivery option chosen |
| `delivery.address` | object |   |   | Where to post the goods: needed for a post option, refused for any other |
| `delivery.address.name` | string | yes | min length 1, max length 200 | Who it is for |
| `delivery.address.line1` | string | yes | min length 1, max length 200 |   |
| `delivery.address.line2` | string |   | max length 200 |   |
| `delivery.address.city` | string |   | max length 100 |   |
| `delivery.address.region` | string |   | max length 100 | State, county or province |
| `delivery.address.postcode` | string |   | max length 20 |   |
| `delivery.address.country` | string | yes | pattern `^[A-Za-z]{2}$` |   |
| `location` | string |   | min length 1, max length 64 | The home location to price it at; left out, the caller's own, else the main one |
| `code` | string |   | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |
| `forPersonId` | string |   | min length 1, max length 64 | Who holds what it gives, when not the buyer: a child linked to the signed-in parent buying it, or anyone staff name. The buyer pays |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string | yes |   |   |
| `channel` | `"online"`, `"in_person"` or null | yes |   | online (posted or collected) or in_person (taken now); null without goods or delivery |
| `lines` | array of object | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].discount` | number | yes |   | The line's share of the deal: it costs total less this |
| `lines[].goods` | boolean | yes |   | Goods: posted, collected or taken now |
| `lines[].availability` | object or null | yes |   |   |
| `lines[].availability.status` | `"in_stock"`, `"low"`, `"sold_out"` | yes |   |   |
| `lines[].availability.available` | number |   |   | How many can be bought now: for staff, and for others when the item shows it |
| `lines[].availability.onHand` | number |   |   | Staff only |
| `lines[].availability.held` | number |   |   | Staff only |
| `delivery` | object or null | yes |   |   |
| `delivery.object` | string | yes |   |   |
| `delivery.recordId` | string | yes |   |   |
| `delivery.title` | string | yes |   |   |
| `delivery.kind` | `"post"`, `"collect"`, `"here"` | yes |   |   |
| `delivery.price` | number | yes |   | The option's own price |
| `delivery.freeOver` | number or null | yes |   | Goods at or above this post free |
| `delivery.free` | boolean | yes |   |   |
| `delivery.charged` | number | yes |   | What the delivery costs on this order: 0 when free |
| `goodsTotal` | number | yes |   | What the goods cost, before the delivery and after the deal (free over counts it) |
| `discount` | number | yes |   | What the deal takes off |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |
| `total` | number | yes |   | What order.start would charge for this basket |
| `ready` | boolean | yes |   | Nothing in `problems`: the order can be started as it is |
| `problems` | array of object | yes |   |   |
| `problems[].rule` | `"delivery_needed"`, `"address_needed"`, `"sold_out"`, `"not_enough"`, `"code_not_valid"` | yes |   |   |
| `problems[].message` | string | yes |   |   |
| `problems[].line` | number |   |   | The position of the line it is about |

## order.recordPayment

Record a payment taken another way than the payment page (a bank transfer, cash, a cheque, a card machine) on an order still owed money: any amount up to what is owed, never more (a drop-in that books a place is paid in full). The order becomes paid (or part paid) as if the provider had been paid, and what it bought is given. The payment names you as the person who received it. Admins are told of one over the amount an admin set, or when the buyer had opened a payment page (a payment made there now is refunded). A person only, with the permission to record payments: AI assistants, MCP clients, automations and extensions are refused. Returns the payment's id and the order.

|  |  |
| --- | --- |
| Permission | `orders:payments` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `amount` | integer | yes | ≥ 1, ≤ 100000000 | What was received, in the currency's minor unit (cents) |
| `kind` | `"transfer"`, `"cash"`, `"cheque"`, `"card_machine"`, `"other"` | yes |   | How it was paid: transfer, cash, cheque, card_machine or other |
| `receivedOn` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The day it was received (YYYY-MM-DD) |
| `reference` | string |   | min length 1, max length 200 | The payer's reference: a bank reference, a cheque number |
| `credit` | boolean |   |   | Use the person's credit first: `amount` is then what they paid for the rest |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `paymentId` | string | yes |   |   |
| `order` | object | yes |   |   |
| `order.id` | string | yes |   |   |
| `order.state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `order.currency` | string | yes |   |   |
| `order.total` | number | yes |   |   |
| `order.paid` | number | yes |   |   |
| `order.balance` | number | yes |   |   |
| `order.refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `order.pay` | `"full"`, `"deposit"` | yes |   |   |
| `order.deposit` | number or null | yes |   |   |
| `order.balanceDueAt` | string or null | yes |   |   |
| `order.expiresAt` | string or null | yes |   |   |
| `order.paidAt` | string or null | yes |   |   |
| `order.createdAt` | string | yes |   |   |
| `order.taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `order.taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `order.taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `order.discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `order.lines` | array of object | yes |   |   |
| `order.lines[].id` | string | yes |   |   |
| `order.lines[].position` | number | yes |   |   |
| `order.lines[].object` | string | yes |   |   |
| `order.lines[].recordId` | string | yes |   |   |
| `order.lines[].title` | string | yes |   |   |
| `order.lines[].quantity` | number | yes |   |   |
| `order.lines[].unitPrice` | number | yes |   |   |
| `order.lines[].total` | number | yes |   |   |
| `order.lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `order.lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `order.adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `order.adjustments[].id` | string | yes |   |   |
| `order.adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `order.adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `order.adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `order.adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `order.adjustments[].reason` | string or null | yes |   |   |
| `order.adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `order.adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `order.adjustments[].createdAt` | string | yes |   |   |
| `order.giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `order.personId` | string or null |   |   |   |
| `order.email` | string or null |   |   |   |
| `order.placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.recordRefund

Record money paid back by hand on a payment that was recorded (taken by transfer, cash and so on): how it went back, how much (default: all that is left on that payment) and why. Nothing is sent: you say you paid it. The order is refunded once everything paid has gone back. Payments made on the payment page are refunded with order.refund instead. A person only, with the refund permission. Returns the refund and the order.

|  |  |
| --- | --- |
| Permission | `orders:refund` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `paymentId` | string | yes | min length 1, max length 64 | The recorded payment it went back on (opy_…) |
| `amount` | integer |   | &gt; 0, ≤ 9007199254740991 | Minor units; default all |
| `kind` | `"transfer"`, `"cash"`, `"cheque"`, `"card_machine"`, `"other"` | yes |   | How it was paid back: transfer, cash, cheque, card_machine or other |
| `reference` | string |   | min length 1, max length 200 | Its reference, if any |
| `reason` | string | yes | min length 1, max length 500 | Why, in staff's words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `refundId` | string | yes |   |   |
| `amount` | number | yes |   |   |
| `order` | object | yes |   |   |
| `order.id` | string | yes |   |   |
| `order.state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `order.currency` | string | yes |   |   |
| `order.total` | number | yes |   |   |
| `order.paid` | number | yes |   |   |
| `order.balance` | number | yes |   |   |
| `order.refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `order.pay` | `"full"`, `"deposit"` | yes |   |   |
| `order.deposit` | number or null | yes |   |   |
| `order.balanceDueAt` | string or null | yes |   |   |
| `order.expiresAt` | string or null | yes |   |   |
| `order.paidAt` | string or null | yes |   |   |
| `order.createdAt` | string | yes |   |   |
| `order.taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `order.taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `order.taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `order.discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `order.lines` | array of object | yes |   |   |
| `order.lines[].id` | string | yes |   |   |
| `order.lines[].position` | number | yes |   |   |
| `order.lines[].object` | string | yes |   |   |
| `order.lines[].recordId` | string | yes |   |   |
| `order.lines[].title` | string | yes |   |   |
| `order.lines[].quantity` | number | yes |   |   |
| `order.lines[].unitPrice` | number | yes |   |   |
| `order.lines[].total` | number | yes |   |   |
| `order.lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `order.lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `order.adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `order.adjustments[].id` | string | yes |   |   |
| `order.adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `order.adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `order.adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `order.adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `order.adjustments[].reason` | string or null | yes |   |   |
| `order.adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `order.adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `order.adjustments[].createdAt` | string | yes |   |   |
| `order.giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `order.personId` | string or null |   |   |   |
| `order.email` | string or null |   |   |   |
| `order.placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.refund

Ask for a refund of an order's payments: all that can be refunded, or `amount` (in the currency's minor unit). Nothing is sent yet: each refund goes to the Approvals inbox, with what will be sent back and to which payment, and a person with the refund permission approves it (an AI assistant can ask, never approve). The order is marked refunded only when the payment provider confirms everything paid has gone back; a part refund is recorded as an amount. A part-paid order is cancelled first. What credit or a gift card paid goes back onto it at once, after the card's part, when a person asks. A gift card's own order is refunded in full, and only while none of the card is used. Returns the refunds asked for and the pending approvals.

|  |  |
| --- | --- |
| Permission | `orders:refund` |
| Risk | `outbound` |
| Audiences | `staff` |
| Also | bookkeeping, never queued for review |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `amount` | integer |   | &gt; 0, ≤ 9007199254740991 | Minor units; default all |
| `reason` | string | yes | min length 1, max length 500 | Why, in staff's words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `refunds` | array of object | yes |   |   |
| `refunds[].id` | string | yes |   |   |
| `refunds[].paymentRef` | string | yes |   |   |
| `refunds[].amount` | number | yes |   |   |
| `refunds[].pendingActionId` | string or null | yes |   |   |
| `pending` | array of map of any | yes |   |   |
| `credited` | number | yes |   | What went back onto the credit or gift card that paid it, at once |

## order.refundAsCredit

Give what a card, cash or a transfer paid on an order back as credit instead of sending the money back. Only when the buyer agreed to it: say so with `agreed`. All that can be refunded, or `amount` (in the currency's minor unit). They can spend it at once; it counts as a refund of the order. What credit itself paid goes back with order.refund. A person only. Returns the order.

|  |  |
| --- | --- |
| Permission | `orders:refund` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `amount` | integer |   | &gt; 0, ≤ 9007199254740991 | Minor units; default all |
| `agreed` | `true` | yes |   | The buyer agreed to credit instead of their money back |
| `reason` | string | yes | min length 1, max length 500 | Why, in staff's words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `amount` | number | yes |   |   |
| `order` | object | yes |   |   |
| `order.id` | string | yes |   |   |
| `order.state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `order.currency` | string | yes |   |   |
| `order.total` | number | yes |   |   |
| `order.paid` | number | yes |   |   |
| `order.balance` | number | yes |   |   |
| `order.refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `order.pay` | `"full"`, `"deposit"` | yes |   |   |
| `order.deposit` | number or null | yes |   |   |
| `order.balanceDueAt` | string or null | yes |   |   |
| `order.expiresAt` | string or null | yes |   |   |
| `order.paidAt` | string or null | yes |   |   |
| `order.createdAt` | string | yes |   |   |
| `order.taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `order.taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `order.taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `order.discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `order.lines` | array of object | yes |   |   |
| `order.lines[].id` | string | yes |   |   |
| `order.lines[].position` | number | yes |   |   |
| `order.lines[].object` | string | yes |   |   |
| `order.lines[].recordId` | string | yes |   |   |
| `order.lines[].title` | string | yes |   |   |
| `order.lines[].quantity` | number | yes |   |   |
| `order.lines[].unitPrice` | number | yes |   |   |
| `order.lines[].total` | number | yes |   |   |
| `order.lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `order.lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `order.adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `order.adjustments[].id` | string | yes |   |   |
| `order.adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `order.adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `order.adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `order.adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `order.adjustments[].reason` | string or null | yes |   |   |
| `order.adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `order.adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `order.adjustments[].createdAt` | string | yes |   |   |
| `order.giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `order.personId` | string or null |   |   |   |
| `order.email` | string or null |   |   |   |
| `order.placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.refundDue

Platform use only (the minute cron): ask for a refund the host owes, recorded when a record bought with its order (a drop-in booking) was cancelled in time or by the business. Asks as order.refund does: nothing is sent; each refund waits in the Approvals inbox for a person with the refund permission (an AI can never approve one).

|  |  |
| --- | --- |
| Permission | `orders:refund` |
| Risk | `outbound` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"asked"`, `"skipped"` | yes |   |   |
| `refunds` | array of object | yes |   |   |
| `refunds[].id` | string | yes |   |   |
| `refunds[].paymentRef` | string | yes |   |   |
| `refunds[].amount` | number | yes |   |   |
| `refunds[].pendingActionId` | string or null | yes |   |   |
| `note` | string or null | yes |   |   |

## order.releaseUnsettled

Platform use only (the minute cron): release one paid guest drop-in still held for no one (an address several People share, not settled by staff) once booking for it has closed: its place goes back and its refund is owed, for a person to approve. One record per call.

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
| `object` | string | yes | min length 1, max length 80 |   |
| `recordId` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `released` | boolean | yes |   |   |

## order.removeCode

Take the promo code off a pending order whose payment page has not opened: the order is priced again without it (a price that applies by itself, such as a membership's, still does). Refused (rule no_code) when the order has no code. A signed-in customer changes their own orders; a guest passes the order's token. Returns the order and its deal.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |

## order.removeGiftCard

Take the gift cards off an order nothing has been paid on, before its payment page opens: what was kept goes back on them. A guest passes the order's token. Returns the order.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.reversePayment

Reverse a payment recorded in error (order.recordPayment): a second entry takes it back off, nothing is deleted, and an order it had paid is part paid again with the amount owed. What the order gave stays: take the right payment or cancel the order. A drop-in's booking is cancelled first. Not for the payment provider's payments (refund those). Admins are told. A person only, with the permission to record payments. Get the payment's id from order.payments. Returns the reversal's id and the order.

|  |  |
| --- | --- |
| Permission | `orders:payments` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `paymentId` | string | yes | min length 1, max length 64 | The recorded payment (opy_…) |
| `reason` | string | yes | min length 1, max length 500 | Why it was entered in error |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `paymentId` | string | yes |   |   |
| `order` | object | yes |   |   |
| `order.id` | string | yes |   |   |
| `order.state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `order.currency` | string | yes |   |   |
| `order.total` | number | yes |   |   |
| `order.paid` | number | yes |   |   |
| `order.balance` | number | yes |   |   |
| `order.refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `order.pay` | `"full"`, `"deposit"` | yes |   |   |
| `order.deposit` | number or null | yes |   |   |
| `order.balanceDueAt` | string or null | yes |   |   |
| `order.expiresAt` | string or null | yes |   |   |
| `order.paidAt` | string or null | yes |   |   |
| `order.createdAt` | string | yes |   |   |
| `order.taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `order.taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `order.taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `order.discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `order.lines` | array of object | yes |   |   |
| `order.lines[].id` | string | yes |   |   |
| `order.lines[].position` | number | yes |   |   |
| `order.lines[].object` | string | yes |   |   |
| `order.lines[].recordId` | string | yes |   |   |
| `order.lines[].title` | string | yes |   |   |
| `order.lines[].quantity` | number | yes |   |   |
| `order.lines[].unitPrice` | number | yes |   |   |
| `order.lines[].total` | number | yes |   |   |
| `order.lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `order.lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `order.adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `order.adjustments[].id` | string | yes |   |   |
| `order.adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `order.adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `order.adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `order.adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `order.adjustments[].reason` | string or null | yes |   |   |
| `order.adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `order.adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `order.adjustments[].createdAt` | string | yes |   |   |
| `order.giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `order.personId` | string or null |   |   |   |
| `order.email` | string or null |   |   |   |
| `order.placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.setPerson

Say whose order it is, for an order that belongs to no one yet because the address it was placed with matched several people. Merge those people first, then pass the one that remains. An order that already has a person is refused. Returns the order.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `personId` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.settings.get

Get the order settings: the deployment's currency, how long an unpaid order lasts, the least a buyer may pay towards a balance, and tax at checkout: whether it is on, and each object for sale that declares a product tax code with the code it is taxed at. Read-only.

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
| `currency` | string or null | yes |   | The one currency every order is in (ISO 4217). Null: not set, nothing can be sold. |
| `expiryMinutes` | number | yes |   | Minutes an order nothing has been paid on lasts. |
| `minPartPayment` | number | yes |   | The least a buyer may pay towards a balance, in the currency's minor unit. |
| `returnOrigins` | array of string | yes |   | The sites a buyer may be sent back to after paying (https origins). |
| `tax` | boolean | yes |   | Whether the payment provider calculates tax at checkout (Stripe Tax). Off until a human admin turns it on. Prices include tax, so what a buyer pays does not change. |
| `taxCodes` | map of string | yes |   | A human admin's product tax code per object, over the one its pack declares. |
| `discountLimit` | object | yes |   | How much staff may take off one order on their own (order.adjust). Above it, a discount waits for an admin. Nothing (0) until a human admin sets it. |
| `discountLimit.percent` | number | yes | ≥ 0, ≤ 100 | At most this percentage of the order |
| `discountLimit.amount` | integer | yes | ≥ 0, ≤ 100000000 | And at most this much, in the currency's minor unit |
| `minCharge` | number | yes |   | The smallest amount an order can be charged, in minor units (0.50 by default): a discount that would leave an order with something to pay but less than this does not apply. It stands in for the payment provider's own minimum. |
| `recordedPaymentNotice` | number | yes |   | Admins are told of a payment recorded by hand (order.recordPayment) for more than this, in minor units. 0 until a human admin sets it: every one is told. |
| `creditMonths` | number or null | yes |   | Months until credit put on a person runs out. Null: it never does. |
| `giftCardAmounts` | array of number | yes |   | The amounts a gift card is sold for, in minor units. None: gift cards are off. |
| `giftCardYears` | number | yes |   | Years a gift card lasts from the day it is paid for. |
| `creditLimit` | number | yes |   | How much credit one member of staff may give in 30 days without an admin's approval, in minor units. |
| `inApp` | boolean | yes |   | People pay by card in the phone app, for what they use in person (ADR 2310) |
| `taxObjects` | array of object | yes |   |   |
| `taxObjects[].object` | string | yes |   |   |
| `taxObjects[].label` | string | yes |   |   |
| `taxObjects[].declared` | string | yes |   | The code its pack declares |
| `taxObjects[].code` | string | yes |   | The code it is taxed at: an admin's, else the pack's |
| `taxObjects[].place` | boolean | yes |   | Taxed where it takes place (an in-person event) |

## order.settings.update

Change the order settings: the currency every order is in, the minutes an unpaid order lasts, the least part payment, the sites a buyer may come back to after paying, whether the payment provider calculates tax at checkout, the product tax code of an object for sale, how much staff may take off an order on their own, or above what a payment recorded by hand tells admins, the smallest amount an order can be charged after a discount, when credit and gift cards run out, the amounts gift cards are sold for, how much credit staff may give without approval, or whether people can pay in the phone app. Only what you pass changes. Orders already started keep the currency they were started in; turning tax on or off changes only payments made from then on. Admins only, and only a human can call it: AI assistants, MCP clients, automations and extensions are refused.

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
| `currency` | string |   |   |   |
| `expiryMinutes` | integer |   | ≥ 5, ≤ 1440 |   |
| `minPartPayment` | integer |   | ≥ 1, ≤ 100000000 |   |
| `returnOrigins` | array of string |   | at most 20 | Replaces the list of sites a buyer may come back to, e.g. https://shop.example.com |
| `tax` | boolean |   |   | Turn tax at checkout on or off. On, the provider taxes each line whose object declares a tax code, inside the price, where the org has a tax registration in its account. |
| `taxCodes` | map of string |   |   | Replaces the admin's product tax codes, by object (e.g. ticketing.tickettype → txcd_50010001). Only objects that declare a tax code may be given one; an object left out is taxed at its pack's code. |
| `discountLimit` | object |   |   | How much staff may take off one order without an admin's approval: at most this percentage of the order and at most this amount (minor units), both at once. |
| `discountLimit.percent` | number | yes | ≥ 0, ≤ 100 | At most this percentage of the order |
| `discountLimit.amount` | integer | yes | ≥ 0, ≤ 100000000 | And at most this much, in the currency's minor unit |
| `minCharge` | integer |   | ≥ 0, ≤ 100000000 | The smallest amount an order can be charged (minor units): a discount leaving less does not apply |
| `recordedPaymentNotice` | integer |   | ≥ 0, ≤ 100000000 | Tell admins of a payment recorded by hand for more than this (minor units) |
| `creditMonths` | integer or null |   |   | Months until credit given from now on runs out; null for never |
| `giftCardAmounts` | array of integer |   | at most 8 | Replaces the amounts a gift card is sold for (minor units); none turns them off |
| `giftCardYears` | integer |   | ≥ 3, ≤ 20 | Years a gift card sold from now on lasts, at least 3 (Australian law) |
| `creditLimit` | integer |   | ≥ 0, ≤ 100000000 | Credit one member of staff may give in 30 days without approval (minor units) |
| `inApp` | boolean |   |   | Whether people pay by card in the phone app, for what they use in person |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | The one currency every order is in (ISO 4217). Null: not set, nothing can be sold. |
| `expiryMinutes` | number | yes |   | Minutes an order nothing has been paid on lasts. |
| `minPartPayment` | number | yes |   | The least a buyer may pay towards a balance, in the currency's minor unit. |
| `returnOrigins` | array of string | yes |   | The sites a buyer may be sent back to after paying (https origins). |
| `tax` | boolean | yes |   | Whether the payment provider calculates tax at checkout (Stripe Tax). Off until a human admin turns it on. Prices include tax, so what a buyer pays does not change. |
| `taxCodes` | map of string | yes |   | A human admin's product tax code per object, over the one its pack declares. |
| `discountLimit` | object | yes |   | How much staff may take off one order on their own (order.adjust). Above it, a discount waits for an admin. Nothing (0) until a human admin sets it. |
| `discountLimit.percent` | number | yes | ≥ 0, ≤ 100 | At most this percentage of the order |
| `discountLimit.amount` | integer | yes | ≥ 0, ≤ 100000000 | And at most this much, in the currency's minor unit |
| `minCharge` | number | yes |   | The smallest amount an order can be charged, in minor units (0.50 by default): a discount that would leave an order with something to pay but less than this does not apply. It stands in for the payment provider's own minimum. |
| `recordedPaymentNotice` | number | yes |   | Admins are told of a payment recorded by hand (order.recordPayment) for more than this, in minor units. 0 until a human admin sets it: every one is told. |
| `creditMonths` | number or null | yes |   | Months until credit put on a person runs out. Null: it never does. |
| `giftCardAmounts` | array of number | yes |   | The amounts a gift card is sold for, in minor units. None: gift cards are off. |
| `giftCardYears` | number | yes |   | Years a gift card lasts from the day it is paid for. |
| `creditLimit` | number | yes |   | How much credit one member of staff may give in 30 days without an admin's approval, in minor units. |
| `inApp` | boolean | yes |   | People pay by card in the phone app, for what they use in person (ADR 2310) |
| `previous` | object | yes |   |   |
| `previous.currency` | string or null | yes |   | The one currency every order is in (ISO 4217). Null: not set, nothing can be sold. |
| `previous.expiryMinutes` | number | yes |   | Minutes an order nothing has been paid on lasts. |
| `previous.minPartPayment` | number | yes |   | The least a buyer may pay towards a balance, in the currency's minor unit. |
| `previous.returnOrigins` | array of string | yes |   | The sites a buyer may be sent back to after paying (https origins). |
| `previous.tax` | boolean | yes |   | Whether the payment provider calculates tax at checkout (Stripe Tax). Off until a human admin turns it on. Prices include tax, so what a buyer pays does not change. |
| `previous.taxCodes` | map of string | yes |   | A human admin's product tax code per object, over the one its pack declares. |
| `previous.discountLimit` | object | yes |   | How much staff may take off one order on their own (order.adjust). Above it, a discount waits for an admin. Nothing (0) until a human admin sets it. |
| `previous.discountLimit.percent` | number | yes | ≥ 0, ≤ 100 | At most this percentage of the order |
| `previous.discountLimit.amount` | integer | yes | ≥ 0, ≤ 100000000 | And at most this much, in the currency's minor unit |
| `previous.minCharge` | number | yes |   | The smallest amount an order can be charged, in minor units (0.50 by default): a discount that would leave an order with something to pay but less than this does not apply. It stands in for the payment provider's own minimum. |
| `previous.recordedPaymentNotice` | number | yes |   | Admins are told of a payment recorded by hand (order.recordPayment) for more than this, in minor units. 0 until a human admin sets it: every one is told. |
| `previous.creditMonths` | number or null | yes |   | Months until credit put on a person runs out. Null: it never does. |
| `previous.giftCardAmounts` | array of number | yes |   | The amounts a gift card is sold for, in minor units. None: gift cards are off. |
| `previous.giftCardYears` | number | yes |   | Years a gift card lasts from the day it is paid for. |
| `previous.creditLimit` | number | yes |   | How much credit one member of staff may give in 30 days without an admin's approval, in minor units. |
| `previous.inApp` | boolean | yes |   | People pay by card in the phone app, for what they use in person (ADR 2310) |

## order.start

Start an order for one or more records that are for sale, as a signed-in customer, a guest (with an email address) or staff. The host prices it from the records: a caller never sends a price or a total. The order starts pending and is not paid: paying happens on the payment provider's page (order.checkout), and only the provider's confirmation marks it paid. An unpaid order expires after a few minutes. Nobody buys without the agreements the business needs for what is bought: refused with rule agreements_due and the documents while any is due (a guest passes their acceptances in `agreements`; a signed-in customer agrees first; staff send a link, sign at the desk or record paper). Goods (things posted, collected or taken now) need a `delivery`: the host adds it as the last line, priced by the host, and refuses goods not sold that way (rule not_sold_here), a post delivery with no address or one outside the option's countries, and what is sold out. order.quote gives the same prices without starting anything. Money off is the host's: a membership's price applies by itself, and `code` is a promo code the buyer typed; the one that takes more off applies (rule code_not_valid, one answer whatever the reason, when the code does not). Returns the order with its lines and amounts in the currency's minor unit; a guest also gets `token`, shown once, which is the only way back to the order (order.view).

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |
| Staff-only input | `anyway`, `leaveOutFees`, `personId`, `soldAt` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lines` | array of object | yes | at least 1, at most 50 | What to buy. There is no price here: the host reads it from each record, and a price or total sent anyway is ignored. |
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
| `pay` | `"full"`, `"deposit"` |   | default `"full"` | full: pay the whole price now. deposit: pay the deposit now and the balance by its due date, when every line offers a deposit. |
| `email` | string |   | max length 320 | The buyer's email address. Required when the caller is not a signed-in customer; a signed-in customer's order uses their account's address and must not pass one. |
| `personId` | string |   | min length 1, max length 64 | Staff only: who is buying, by id, in place of `email`. Their receipt goes to the address on file, if there is one |
| `soldAt` | string |   | min length 1, max length 64 | Staff only: the location it is sold at, whose shelf it comes off. Left out, the order's own |
| `forPersonId` | string |   | min length 1, max length 64 | Who holds what it gives, when not the buyer: a child linked to the signed-in parent buying it, or anyone staff name. The buyer pays |
| `agreements` | array of object |   | at most 20 | A visitor without an account only: what they agreed to on the way to paying, one entry per document the host says is due (each document's current version, the name they typed, a signature for a document agreed to by drawing, every answer for a health form). A signed-in customer agrees first (me.agreements.accept); staff never agree for anyone. |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version's id (agv_…) the visitor read |
| `agreements[].typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |
| `code` | string |   | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |
| `location` | string |   | min length 1, max length 64 | The home location of a buyer who is new here: whose prices they pay. Kept as theirs. Refused (rule home_location) when it is not the home location they have, which is the main one for anybody who already holds something and never chose |
| `delivery` | object |   |   | How the goods get to the buyer, when the order has goods (records sold as goods): one delivery option (posted, collected, or taken now in person) and, to post, the address. Required with goods, refused without. The host prices it (free over an amount when the option says so) and works out from it whether the order is online or in person; each goods line must be sold there. |
| `delivery.object` | string | yes | min length 1, max length 80 | The delivery option's object |
| `delivery.id` | string | yes | min length 1, max length 64 | The delivery option chosen |
| `delivery.address` | object |   |   | Where to post the goods: needed for a post option, refused for any other |
| `delivery.address.name` | string | yes | min length 1, max length 200 | Who it is for |
| `delivery.address.line1` | string | yes | min length 1, max length 200 |   |
| `delivery.address.line2` | string |   | max length 200 |   |
| `delivery.address.city` | string |   | max length 100 |   |
| `delivery.address.region` | string |   | max length 100 | State, county or province |
| `delivery.address.postcode` | string |   | max length 20 |   |
| `delivery.address.country` | string | yes | pattern `^[A-Za-z]{2}$` |   |
| `leaveOutFees` | array of string |   | at most 10 | Staff only: joining fees of a plan paid once that this person is not charged, by id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `token` | string or null | yes |   | A guest's key to this order. Null for everyone else. |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |

## order.startHeld

From a pack's tool: make a record that is bought when it is made (a drop-in booking for a class) and start its order, in one step. The record is held for the order (a place in the class) while it is unpaid, and the host prices it: a caller never sends a price. Paying on the provider's page (order.checkout) moves it on; the order expiring unpaid releases it. `values` are the record's fields a customer may set (its class); whose it is is the caller, or with forPersonId a child staff linked to them. A guest gives their email address and is matched to no one until the payment is verified (the answer is the same whatever it matches). The record's own rules apply as for the caller's own booking (when booking opens and closes, booked by staff only, places left, one per person). A membership's price applies by itself, and `code` is a promo code the buyer typed (the better of the two). Returns the order; a guest also gets `token`, shown once.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff`, `customer`, `public` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | The object to make a record of, e.g. bookings.booking |
| `values` | map of any |   | default `{}` | The record's fields a customer may set, e.g. { class: &lt;id&gt; } |
| `forPersonId` | string |   | min length 1, max length 64 | A child linked to the signed-in customer to make it for (ADR 0540) |
| `email` | string |   | max length 320 | The buyer's address: required for a guest; a signed-in customer passes none |
| `agreements` | array of object |   | at most 20 | A visitor without an account only: what they agreed to on the way to paying, one entry per document the host says is due (each document's current version, the name they typed, a signature for a document agreed to by drawing, every answer for a health form). A signed-in customer agrees first (me.agreements.accept); staff never agree for anyone. |
| `agreements[].versionId` | string | yes | min length 1, max length 64 | The version's id (agv_…) the visitor read |
| `agreements[].typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `agreements[].signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `agreements[].signature.width` | `1000` | yes |   |   |
| `agreements[].signature.height` | `400` | yes |   |   |
| `agreements[].signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `agreements[].answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `agreements[].answers[].key` | string | yes | min length 1, max length 40 |   |
| `agreements[].answers[].yes` | boolean | yes |   |   |
| `agreements[].answers[].note` | string |   | max length 1000 |   |
| `code` | string |   | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |
| `inApp` | boolean |   |   | It will be paid for in the phone app: refused for anything used online, and held for the pack's own minutes |
| `price` | number |   | &gt; 0, ≤ 1000000 | The price of one, only from the pack's own tool where its object lets it say |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `recordId` | string | yes |   | The record made and held for the order |
| `token` | string or null | yes |   | A guest's key to this order. Null for everyone else. |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |

## order.startInApp

Start an order from the phone app, for things used in person: a pass, a plan paid upfront, an event, gear. As order.start, which prices it; anything used online is refused (rule online_only: it is bought on the website), and so is everything while the business has paying in the app turned off. order.payInApp pays it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lines` | array of object | yes | at least 1, at most 50 | What to buy. There is no price here: the host reads it from each record, and a price or total sent anyway is ignored. |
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
| `forPersonId` | string |   | min length 1, max length 64 | Who holds what it gives, when not the buyer: a child linked to the signed-in parent buying it, or anyone staff name. The buyer pays |
| `code` | string |   | min length 1, max length 64 | A promo code the buyer typed. The host decides what it takes off, from the discount it names: the better for the buyer of it and any membership's price applies. One answer for a code that does not apply, whatever the reason. |
| `location` | string |   | min length 1, max length 64 | The home location of a buyer who is new here: whose prices they pay. Kept as theirs. Refused (rule home_location) when it is not the home location they have, which is the main one for anybody who already holds something and never chose |
| `delivery` | object |   |   | How the goods get to the buyer, when the order has goods (records sold as goods): one delivery option (posted, collected, or taken now in person) and, to post, the address. Required with goods, refused without. The host prices it (free over an amount when the option says so) and works out from it whether the order is online or in person; each goods line must be sold there. |
| `delivery.object` | string | yes | min length 1, max length 80 | The delivery option's object |
| `delivery.id` | string | yes | min length 1, max length 64 | The delivery option chosen |
| `delivery.address` | object |   |   | Where to post the goods: needed for a post option, refused for any other |
| `delivery.address.name` | string | yes | min length 1, max length 200 | Who it is for |
| `delivery.address.line1` | string | yes | min length 1, max length 200 |   |
| `delivery.address.line2` | string |   | max length 200 |   |
| `delivery.address.city` | string |   | max length 100 |   |
| `delivery.address.region` | string |   | max length 100 | State, county or province |
| `delivery.address.postcode` | string |   | max length 20 |   |
| `delivery.address.country` | string | yes | pattern `^[A-Za-z]{2}$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
| `deal` | object or null | yes |   | The order's one deal: a promo code or a price that applied by itself; null: none |
| `deal.kind` | `"code"`, `"automatic"` | yes |   | code: a promo code; automatic: e.g. a membership's price |
| `deal.title` | string | yes |   | The discount's name |
| `deal.amount` | number | yes |   | What it takes off the order, in the currency's minor unit |
| `codeApplied` | boolean or null | yes |   | Whether the code given is the deal: false when a better one applied instead (a membership's price); null when no code was given |

## order.takeFree

From a pack's tool: a signed-in customer takes something that costs nothing and is one for each person (a free visit, a free trial), for themselves or a child linked to them. The host asks everything buying it would, uses the person's one, and gives it at once. Refused with rule not_free when it costs anything, and once_per_person when they have had theirs, with the day the next can be from when there is one.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | The object of the record to take |
| `id` | string | yes | min length 1, max length 64 | The record to take |
| `forPersonId` | string |   | min length 1, max length 64 | A child linked to the signed-in parent, who will hold it |
| `firstDay` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The first day, when its buyer picks it |
| `location` | string |   | min length 1, max length 64 | The home location of someone new |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `recordId` | string | yes |   |   |
| `title` | string | yes |   |   |

## order.toPay

What paying for an order now would take, before its payment page opens: what is due, what a gift card on it pays, what the buyer's credit pays, and what is left for the card. `amount` and `credit` as in order.checkout, which charges the same. Holds nothing. A guest passes the order's token and has no credit; a signed-in customer's own orders only. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string |   | min length 1, max length 128 | A guest's token for the order |
| `amount` | integer |   | &gt; 0, ≤ 9007199254740991 | Part-paid orders only |
| `credit` | boolean |   |   | False: without the buyer's credit |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string | yes |   |   |
| `due` | number | yes |   |   |
| `giftCard` | number | yes |   | What gift cards on the order pay of it |
| `credit` | number | yes |   | What the buyer's credit pays of it |
| `card` | number | yes |   | What is left for the payment page |
| `creditToUse` | number | yes |   | What their credit would pay, were it used |
| `takesGiftCard` | boolean | yes |   | Whether a gift card's code can be used on it |

## order.unadjust

Take a discount off a pending order whose payment page has not opened: the order's total goes back up by what it took off. Get the discount's id from order.get. An AI's request always waits for an admin. Returns the order.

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
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `adjustmentId` | string | yes | min length 1, max length 64 | The discount to take off (oad_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.upfrontSweep

Platform use only: end what plans paid once, upfront, gave when their time is over (the minute cron). Nothing is charged or refunded. Returns how many ended.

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
| `ended` | number | yes |   |   |

## order.useCredit

At the desk: pay an order with the credit of the person it is for (for a child's drop-in, the child's first). It pays all it can, up to what is owed; a drop-in that books a place is paid in full or not at all, so record the rest at the same time instead (order.recordPayment with credit). An order that comes to nothing (free with a plan) uses none and is finished by it: paid, and what it sold is given. Never for a plan, an invoice or a gift card. A person only, with the permission to record payments. Returns what was used and the order.

|  |  |
| --- | --- |
| Permission | `orders:payments` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `used` | number | yes |   |   |
| `order` | object | yes |   |   |
| `order.id` | string | yes |   |   |
| `order.state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `order.currency` | string | yes |   |   |
| `order.total` | number | yes |   |   |
| `order.paid` | number | yes |   |   |
| `order.balance` | number | yes |   |   |
| `order.refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `order.pay` | `"full"`, `"deposit"` | yes |   |   |
| `order.deposit` | number or null | yes |   |   |
| `order.balanceDueAt` | string or null | yes |   |   |
| `order.expiresAt` | string or null | yes |   |   |
| `order.paidAt` | string or null | yes |   |   |
| `order.createdAt` | string | yes |   |   |
| `order.taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `order.taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `order.taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `order.discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `order.lines` | array of object | yes |   |   |
| `order.lines[].id` | string | yes |   |   |
| `order.lines[].position` | number | yes |   |   |
| `order.lines[].object` | string | yes |   |   |
| `order.lines[].recordId` | string | yes |   |   |
| `order.lines[].title` | string | yes |   |   |
| `order.lines[].quantity` | number | yes |   |   |
| `order.lines[].unitPrice` | number | yes |   |   |
| `order.lines[].total` | number | yes |   |   |
| `order.lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `order.lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `order.adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `order.adjustments[].id` | string | yes |   |   |
| `order.adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `order.adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `order.adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `order.adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `order.adjustments[].reason` | string or null | yes |   |   |
| `order.adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `order.adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `order.adjustments[].createdAt` | string | yes |   |   |
| `order.giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `order.personId` | string or null |   |   |   |
| `order.email` | string or null |   |   |   |
| `order.placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |

## order.view

See one order with the token it was started with (a guest's link from order.start or the confirmation email). The token opens that order only, while it is open and for 30 days after it closes. A wrong id, a wrong token and an old link are all not found. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | Order id (ord_…) |
| `token` | string | yes | min length 1, max length 128 | The order's token |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"pending"`, `"part_paid"`, `"paid"`, `"cancelled"`, `"expired"`, `"refunded"` | yes |   |   |
| `currency` | string | yes |   |   |
| `total` | number | yes |   |   |
| `paid` | number | yes |   |   |
| `balance` | number | yes |   |   |
| `refunded` | number | yes |   | What has gone back to the buyer, confirmed by the provider |
| `pay` | `"full"`, `"deposit"` | yes |   |   |
| `deposit` | number or null | yes |   |   |
| `balanceDueAt` | string or null | yes |   |   |
| `expiresAt` | string or null | yes |   |   |
| `paidAt` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `taxAmount` | number | yes |   | The tax inside what has been paid, as the payment provider calculated it. Prices include it, so it does not add to the total. Zero when tax is off or none was charged. |
| `taxRefunded` | number | yes |   | The tax the provider said went back with refunds |
| `taxCountry` | string or null | yes |   | The country the latest taxed payment was for |
| `discount` | number | yes |   | Money taken off the order (its discounts), already out of the total |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].object` | string | yes |   |   |
| `lines[].recordId` | string | yes |   |   |
| `lines[].title` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].taxAmount` | number | yes |   | The tax inside this line's payments, as the payment provider calculated it |
| `lines[].discount` | number | yes |   | The line's share of the order's discounts: it costs total less this |
| `adjustments` | array of object |   |   | Staff only: the discounts on the order, in the order they were given |
| `adjustments[].id` | string | yes |   |   |
| `adjustments[].lineId` | string or null | yes |   | The line it is on; null: spread over the order |
| `adjustments[].kind` | `"code"`, `"automatic"`, `"staff"`, `"referral"` | yes |   |   |
| `adjustments[].amount` | number | yes |   | What it took off, in the currency's minor unit |
| `adjustments[].percent` | number or null | yes |   | The percentage asked for, when it was one |
| `adjustments[].reason` | string or null | yes |   |   |
| `adjustments[].givenBy` | string or null | yes |   | The staff account that gave it |
| `adjustments[].approval` | string or null | yes |   | The approval it waited in, when it did |
| `adjustments[].createdAt` | string | yes |   |   |
| `giftCard` | number |   |   | order.view and the gift card operations: what gift cards on it pay, not yet taken |
| `personId` | string or null |   |   |   |
| `email` | string or null |   |   |   |
| `placedAs` | `"customer"`, `"public"`, `"staff"` |   |   |   |
