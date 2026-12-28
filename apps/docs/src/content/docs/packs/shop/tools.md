---
title: "Shop: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.shop.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### stockLevels

The stock of the shop's active variants: on hand, held by orders being paid for, available, the reorder level and quantity, and the usual supplier, lowest first. Use lowOnly for 'what's low?' (on hand at or below the reorder level), and category or supplierId to narrow it. Numbers are the host's, kept from the stock ledger; this changes nothing. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:read`, `shop:stock` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lowOnly` | boolean |   |   | Only variants at or below their reorder level |
| `category` | string |   | max length 80 | Only items of this category |
| `supplierId` | string |   | max length 64 | Only variants this organisation supplies |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variants` | array of object | yes |   |   |
| `variants[].variantId` | string | yes |   |   |
| `variants[].variant` | string or null | yes |   |   |
| `variants[].itemId` | string or null | yes |   |   |
| `variants[].item` | string or null | yes |   |   |
| `variants[].category` | string or null | yes |   |   |
| `variants[].counted` | boolean | yes |   | False: nobody counts it, and it is always in stock |
| `variants[].onHand` | number or null | yes |   | On the shelf now: opening, received and returned, less sold. Null: not counted |
| `variants[].held` | number or null | yes |   | Held by orders being paid for |
| `variants[].available` | number or null | yes |   | On hand less held: what can still be sold |
| `variants[].reorderAt` | number or null | yes |   |   |
| `variants[].reorderQty` | number or null | yes |   |   |
| `variants[].low` | boolean | yes |   | On hand is at or below the reorder level |
| `variants[].supplierId` | string or null | yes |   |   |
| `variants[].supplier` | string or null | yes |   |   |
| `truncated` | boolean | yes |   |   |

### shipmentsToSend

What paid online orders have left to do: shipments to pack, packed ones to send or have ready, and those waiting to be collected, oldest first, with the buyer's name, the kind (post or collect), where to collect and the tracking reference. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"to_pack"`, `"packed"`, `"ready"` |   |   | Only shipments in this state; left out, all three |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shipments` | array of object | yes |   |   |
| `shipments[].id` | string | yes |   |   |
| `shipments[].name` | string or null | yes |   |   |
| `shipments[].orderId` | string or null | yes |   |   |
| `shipments[].kind` | string or null | yes |   | post or collect |
| `shipments[].state` | string or null | yes |   |   |
| `shipments[].tracking` | string or null | yes |   |   |
| `shipments[].collectAt` | string or null | yes |   |   |
| `shipments[].buyerId` | string or null | yes |   |   |
| `shipments[].buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipments[].createdAt` | string or null | yes |   |   |

### markPacked

Mark a shipment packed: its goods are boxed and waiting to be sent or collected. Safe to call twice; two people at once: one marks it, the other is told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |
| Button on | `shop.shipment` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shipmentId` | string | yes | min length 1, max length 64 | The shipment's id |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `shipment` | object | yes |   |   |
| `shipment.id` | string | yes |   |   |
| `shipment.name` | string or null | yes |   |   |
| `shipment.orderId` | string or null | yes |   |   |
| `shipment.kind` | string or null | yes |   | post or collect |
| `shipment.state` | string or null | yes |   |   |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |

### markSent

Mark a posted shipment sent, with the carrier's tracking reference if there is one. It cannot be undone. The buyer sees the state and the reference on their own shipments.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |
| Button on | `shop.shipment` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shipmentId` | string | yes | min length 1, max length 64 | The shipment's id |
| `tracking` | string |   | max length 200 | The carrier's tracking reference |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `shipment` | object | yes |   |   |
| `shipment.id` | string | yes |   |   |
| `shipment.name` | string or null | yes |   |   |
| `shipment.orderId` | string or null | yes |   |   |
| `shipment.kind` | string or null | yes |   | post or collect |
| `shipment.state` | string or null | yes |   |   |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |

### markReady

Mark a shipment to collect as ready: its goods are waiting where the buyer collects them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |
| Button on | `shop.shipment` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shipmentId` | string | yes | min length 1, max length 64 | The shipment's id |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `shipment` | object | yes |   |   |
| `shipment.id` | string | yes |   |   |
| `shipment.name` | string or null | yes |   |   |
| `shipment.orderId` | string or null | yes |   |   |
| `shipment.kind` | string or null | yes |   | post or collect |
| `shipment.state` | string or null | yes |   |   |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |

### markCollected

Mark a ready shipment collected: the buyer has picked it up. It cannot be undone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |
| Button on | `shop.shipment` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `shipmentId` | string | yes | min length 1, max length 64 | The shipment's id |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | boolean | yes |   |   |
| `message` | string | yes |   |   |
| `shipment` | object | yes |   |   |
| `shipment.id` | string | yes |   |   |
| `shipment.name` | string or null | yes |   |   |
| `shipment.orderId` | string or null | yes |   |   |
| `shipment.kind` | string or null | yes |   | post or collect |
| `shipment.state` | string or null | yes |   |   |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |

### itemsOnSale

The shop's items on sale online, by name: each published item sold online (or online and in person) with its pictures, description, category, the options a buyer picks from and its active variants, each with its price (major unit of `currency`), most per order and whether it is in stock, as the variant may tell. Pass `slug` (or `item`) for one item's page, `category` for one category. Only what the public may read: a draft or unpublished item, a retired variant and an item sold only in person are not here. Prices are shown as published; order.quote prices a basket. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `slug` | string |   | min length 1, max length 200 | Only the item at this address |
| `item` | string |   | min length 1, max length 64 | Only this item (its record id) |
| `category` | string |   | min length 1, max length 80 | Only items of this category |
| `limit` | integer |   | ≥ 1, ≤ 50, default `24` |   |
| `cursor` | string |   | max length 1000 | nextCursor from the page before |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string or null | yes |   |   |
| `items[].slug` | string or null | yes |   | Its address on the site: /shop/&lt;slug&gt; |
| `items[].description` | any | yes |   | Rich text (the platform's document), or null |
| `items[].category` | string or null | yes |   |   |
| `items[].pictures` | array of object | yes |   | Up to three, in order; the first is the tile's |
| `items[].pictures[].media` | string | yes |   |   |
| `items[].pictures[].alt` | string | yes |   |   |
| `items[].options` | array of object | yes |   | What a buyer chooses (Size, Colour) and the values offered |
| `items[].options[].name` | string | yes |   |   |
| `items[].options[].values` | array of string | yes |   |   |
| `items[].variants` | array of object | yes |   |   |
| `items[].variants[].id` | string | yes |   | The variant: what order.quote and order.start take |
| `items[].variants[].name` | string or null | yes |   |   |
| `items[].variants[].values` | array of string or null | yes |   | Its value of each option, in order |
| `items[].variants[].price` | number or null | yes |   | In the major unit of `currency` |
| `items[].variants[].maxPerOrder` | number or null | yes |   | The most one order may hold; null: 10 |
| `items[].variants[].stock` | object | yes |   |   |
| `items[].variants[].stock.status` | `"in_stock"`, `"low"`, `"sold_out"` | yes |   |   |
| `items[].variants[].stock.available` | number |   |   | How many can be bought now: only when the variant shows a count |
| `items[].priceFrom` | number or null | yes |   | The lowest variant price, for a tile's From |
| `items[].priceTo` | number or null | yes |   |   |
| `items[].currency` | string or null | yes |   | The currency the prices are in: the deployment's one, from the host |
| `items[].stock` | object | yes |   | Sold out when every variant is |
| `items[].stock.status` | `"in_stock"`, `"low"`, `"sold_out"` | yes |   |   |
| `items[].stock.available` | number |   |   | How many can be bought now: only when the variant shows a count |
| `categories` | array of string | yes |   | The categories of the items on this page, for a shop page's filter |
| `nextCursor` | string or null | yes |   |   |

### deliveryOptions

The ways an online order can reach its buyer, for a checkout's choice: each active post option (its price, free over an amount, the countries it posts to) and each collect option (where to collect). An option with no price yet is not offered. Take it now is for buying at the business, not here. Prices are in the major unit of `currency`, shown as set: order.quote prices the order with the option chosen, and the host refuses an option that is off or does not post to the address. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `options` | array of object | yes |   |   |
| `options[].id` | string | yes |   | The option: order.quote and order.start take it as the delivery |
| `options[].object` | `"shop.delivery"` | yes |   |   |
| `options[].name` | string or null | yes |   |   |
| `options[].kind` | `"post"`, `"collect"` | yes |   |   |
| `options[].price` | number or null | yes |   | Postage in the major unit of `currency`; 0 is free |
| `options[].freeOver` | number or null | yes |   | No postage when the goods come to at least this |
| `options[].countries` | array of string | yes |   | Post only: the two-letter countries it posts to; empty with everywhereElse |
| `options[].everywhereElse` | boolean | yes |   | Post only: it posts everywhere no other option names |
| `options[].collectAt` | string or null | yes |   | Collect only: where the buyer picks it up |
| `currency` | string or null | yes |   |   |

### hires

What can be hired: gear and lockers people bring back, with how long each is for, what it costs, its numbers or how many there are, and how many are out now. `plans`: the plans a cheaper price can be for, null where there are none. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:lend`, `shop:hireSetup` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | Only this one |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hires` | array of object | yes |   |   |
| `hires[].id` | string | yes |   |   |
| `hires[].name` | string | yes |   |   |
| `hires[].description` | string or null | yes |   |   |
| `hires[].picture` | object or null | yes |   |   |
| `hires[].picture.media` | string | yes |   |   |
| `hires[].picture.alt` | string | yes |   |   |
| `hires[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `hires[].length` | number or null | yes |   |   |
| `hires[].lengthUnit` | `"visit"`, `"hours"`, `"days"`, `"weeks"` | yes |   |   |
| `hires[].price` | number or null | yes |   |   |
| `hires[].weekPrice` | number or null | yes |   |   |
| `hires[].monthPrice` | number or null | yes |   |   |
| `hires[].memberPrice` | number or null | yes |   |   |
| `hires[].memberPlans` | array of string | yes |   |   |
| `hires[].notBack` | number or null | yes |   |   |
| `hires[].open` | boolean | yes |   | People take one themselves in the app |
| `hires[].total` | number | yes |   |   |
| `hires[].out` | number | yes |   |   |
| `hires[].units` | array of object | yes |   |   |
| `hires[].units[].id` | string | yes |   |   |
| `hires[].units[].name` | string | yes |   |   |
| `hires[].units[].size` | string or null | yes |   |   |
| `hires[].units[].location` | string or null | yes |   |   |
| `hires[].units[].shared` | boolean | yes |   | Several alike, with no numbers on them |
| `hires[].units[].most` | number | yes |   | How many: 1 for a numbered one |
| `hires[].units[].out` | number | yes |   | How many are out now |
| `plans` | array of object or null | yes |   |   |
| `plans.id` | string | yes |   |   |
| `plans.name` | string | yes |   |   |
| `currency` | string or null | yes |   |   |

### findPeople

Look a person up by name to lend or sell them something: at most 10 people whose name contains the text, each with their email so two of one name are told apart. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | min length 2, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].id` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].email` | string or null | yes |   |   |

### saveHire

Add or change something people can hire: how many there are (`counts`, one for each location) or each numbered one (`units`), how long it is for, its price, a price each week or month for one that is kept, and what staff may charge when it isn't brought back. A numbered one left out of `units` is taken off the list; somebody who has it keeps it until it is back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:hireSetup` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 64 | Left out: a new one |
| `name` | string | yes | min length 1, max length 80 |   |
| `description` | string or null |   |   |   |
| `picture` | object or null |   |   |   |
| `picture.media` | string | yes |   |   |
| `picture.alt` | string | yes |   |   |
| `kind` | `"gear"`, `"locker"` | yes |   |   |
| `length` | integer or null | yes |   |   |
| `lengthUnit` | `"visit"`, `"hours"`, `"days"`, `"weeks"` | yes |   |   |
| `price` | number or null | yes |   |   |
| `weekPrice` | number or null | yes |   |   |
| `monthPrice` | number or null | yes |   |   |
| `memberPrice` | number or null | yes |   |   |
| `memberPlans` | array of string |   | at most 100 |   |
| `notBack` | number or null | yes |   |   |
| `open` | boolean | yes |   |   |
| `counts` | array of object |   | at most 100 | Several alike, with no numbers |
| `counts[].location` | string or null |   |   | Where they are kept; left out, anywhere |
| `counts[].count` | integer | yes | ≥ 0, ≤ 10000 |   |
| `units` | array of object |   | at most 500 | Numbered ones, in order |
| `units[].id` | string |   | min length 1, max length 64 | Left out: a new one |
| `units[].name` | string | yes | min length 1, max length 80 | Glove set 4, Locker 12 |
| `units[].size` | string or null |   |   |   |
| `units[].location` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hire` | object | yes |   |   |
| `hire.id` | string | yes |   |   |
| `hire.name` | string | yes |   |   |
| `hire.description` | string or null | yes |   |   |
| `hire.picture` | object or null | yes |   |   |
| `hire.picture.media` | string | yes |   |   |
| `hire.picture.alt` | string | yes |   |   |
| `hire.kind` | `"gear"`, `"locker"` | yes |   |   |
| `hire.length` | number or null | yes |   |   |
| `hire.lengthUnit` | `"visit"`, `"hours"`, `"days"`, `"weeks"` | yes |   |   |
| `hire.price` | number or null | yes |   |   |
| `hire.weekPrice` | number or null | yes |   |   |
| `hire.monthPrice` | number or null | yes |   |   |
| `hire.memberPrice` | number or null | yes |   |   |
| `hire.memberPlans` | array of string | yes |   |   |
| `hire.notBack` | number or null | yes |   |   |
| `hire.open` | boolean | yes |   | People take one themselves in the app |
| `hire.total` | number | yes |   |   |
| `hire.out` | number | yes |   |   |
| `hire.units` | array of object | yes |   |   |
| `hire.units[].id` | string | yes |   |   |
| `hire.units[].name` | string | yes |   |   |
| `hire.units[].size` | string or null | yes |   |   |
| `hire.units[].location` | string or null | yes |   |   |
| `hire.units[].shared` | boolean | yes |   | Several alike, with no numbers on them |
| `hire.units[].most` | number | yes |   | How many: 1 for a numbered one |
| `hire.units[].out` | number | yes |   | How many are out now |

### whatsOut

Who has something of ours: everything out now, the late ones first and then by when it is due back, and what is kept for a booking in the next day, to hand out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | Only what is kept at this location, or at none |
| `personId` | string |   | min length 1, max length 64 | Only this person's |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `out` | array of object | yes |   |   |
| `out[].id` | string | yes |   |   |
| `out[].name` | string | yes |   | Which one: Locker 12 |
| `out[].hireId` | string | yes |   |   |
| `out[].hire` | string | yes |   |   |
| `out[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `out[].size` | string or null | yes |   |   |
| `out[].personId` | string or null | yes |   |   |
| `out[].person` | string | yes |   |   |
| `out[].state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `out[].outAt` | string | yes |   |   |
| `out[].due` | string or null | yes |   | Null: kept until it is given up |
| `out[].each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `out[].paidTo` | string or null | yes |   |   |
| `out[].price` | number | yes |   |   |
| `out[].notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `out[].charged` | number or null | yes |   | What was charged for it already |
| `out[].shared` | boolean | yes |   |   |
| `out[].location` | string or null | yes |   |   |
| `needed` | array of object | yes |   |   |
| `needed[].id` | string | yes |   |   |
| `needed[].name` | string | yes |   | Which one: Locker 12 |
| `needed[].hireId` | string | yes |   |   |
| `needed[].hire` | string | yes |   |   |
| `needed[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `needed[].size` | string or null | yes |   |   |
| `needed[].personId` | string or null | yes |   |   |
| `needed[].person` | string | yes |   |   |
| `needed[].state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `needed[].outAt` | string | yes |   |   |
| `needed[].due` | string or null | yes |   | Null: kept until it is given up |
| `needed[].each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `needed[].paidTo` | string or null | yes |   |   |
| `needed[].price` | number | yes |   |   |
| `needed[].notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `needed[].charged` | number or null | yes |   | What was charged for it already |
| `needed[].shared` | boolean | yes |   |   |
| `needed[].location` | string or null | yes |   |   |
| `timezone` | string or null | yes |   |   |

### lendOne

Lend something at the desk to one person, now. The host picks a free one unless `unit` names one, at `location` when that is given, says when it is due back, and puts what it costs on their next payment, or on an order to pay when they have none coming.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:lend` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hire` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |
| `each` | `"once"`, `"week"`, `"month"` |   | default `"once"` |   |
| `unit` | string |   | min length 1, max length 64 |   |
| `location` | string |   | min length 1, max length 64 | Where it is lent: only one kept there, or at none |
| `due` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it is due back, if not the usual time |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loan` | object | yes |   |   |
| `loan.id` | string | yes |   |   |
| `loan.name` | string | yes |   | Which one: Locker 12 |
| `loan.hireId` | string | yes |   |   |
| `loan.hire` | string | yes |   |   |
| `loan.kind` | `"gear"`, `"locker"` | yes |   |   |
| `loan.size` | string or null | yes |   |   |
| `loan.personId` | string or null | yes |   |   |
| `loan.person` | string | yes |   |   |
| `loan.state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `loan.outAt` | string | yes |   |   |
| `loan.due` | string or null | yes |   | Null: kept until it is given up |
| `loan.each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `loan.paidTo` | string or null | yes |   |   |
| `loan.price` | number | yes |   |   |
| `loan.notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `loan.charged` | number or null | yes |   | What was charged for it already |
| `loan.shared` | boolean | yes |   |   |
| `loan.location` | string or null | yes |   |   |

### handOut

Hand out something kept for a booking. `unit` names the one they took, when it is not the one kept (another size).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loanId` | string | yes | min length 1, max length 64 | The hire's id (whatsOut) |
| `unit` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loan` | object | yes |   |   |
| `loan.id` | string | yes |   |   |
| `loan.name` | string | yes |   | Which one: Locker 12 |
| `loan.hireId` | string | yes |   |   |
| `loan.hire` | string | yes |   |   |
| `loan.kind` | `"gear"`, `"locker"` | yes |   |   |
| `loan.size` | string or null | yes |   |   |
| `loan.personId` | string or null | yes |   |   |
| `loan.person` | string | yes |   |   |
| `loan.state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `loan.outAt` | string | yes |   |   |
| `loan.due` | string or null | yes |   | Null: kept until it is given up |
| `loan.each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `loan.paidTo` | string or null | yes |   |   |
| `loan.price` | number | yes |   |   |
| `loan.notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `loan.charged` | number or null | yes |   | What was charged for it already |
| `loan.shared` | boolean | yes |   |   |
| `loan.location` | string or null | yes |   |   |

### giveBack

Something hired is back: it is free for the next person at once. For a locker, this ends it, and nothing more is charged from today.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loanId` | string | yes | min length 1, max length 64 | The hire's id (whatsOut) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loan` | object | yes |   |   |
| `loan.id` | string | yes |   |   |
| `loan.name` | string | yes |   | Which one: Locker 12 |
| `loan.hireId` | string | yes |   |   |
| `loan.hire` | string | yes |   |   |
| `loan.kind` | `"gear"`, `"locker"` | yes |   |   |
| `loan.size` | string or null | yes |   |   |
| `loan.personId` | string or null | yes |   |   |
| `loan.person` | string | yes |   |   |
| `loan.state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `loan.outAt` | string | yes |   |   |
| `loan.due` | string or null | yes |   | Null: kept until it is given up |
| `loan.each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `loan.paidTo` | string or null | yes |   |   |
| `loan.price` | number | yes |   |   |
| `loan.notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `loan.charged` | number or null | yes |   | What was charged for it already |
| `loan.shared` | boolean | yes |   |   |
| `loan.location` | string or null | yes |   |   |

### putBackOut

Undo giveBack: they still have it. Refused when somebody else has it by now.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loanId` | string | yes | min length 1, max length 64 | The hire's id (whatsOut) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loan` | object | yes |   |   |
| `loan.id` | string | yes |   |   |
| `loan.name` | string | yes |   | Which one: Locker 12 |
| `loan.hireId` | string | yes |   |   |
| `loan.hire` | string | yes |   |   |
| `loan.kind` | `"gear"`, `"locker"` | yes |   |   |
| `loan.size` | string or null | yes |   |   |
| `loan.personId` | string or null | yes |   |   |
| `loan.person` | string | yes |   |   |
| `loan.state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `loan.outAt` | string | yes |   |   |
| `loan.due` | string or null | yes |   | Null: kept until it is given up |
| `loan.each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `loan.paidTo` | string or null | yes |   |   |
| `loan.price` | number | yes |   |   |
| `loan.notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `loan.charged` | number or null | yes |   | What was charged for it already |
| `loan.shared` | boolean | yes |   |   |
| `loan.location` | string or null | yes |   |   |

### longer

Give somebody longer with something: a new time it is due back. Refused when it is promised to somebody else before then.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loanId` | string | yes | min length 1, max length 64 | The hire's id (whatsOut) |
| `due` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `loan` | object | yes |   |   |
| `loan.id` | string | yes |   |   |
| `loan.name` | string | yes |   | Which one: Locker 12 |
| `loan.hireId` | string | yes |   |   |
| `loan.hire` | string | yes |   |   |
| `loan.kind` | `"gear"`, `"locker"` | yes |   |   |
| `loan.size` | string or null | yes |   |   |
| `loan.personId` | string or null | yes |   |   |
| `loan.person` | string | yes |   |   |
| `loan.state` | `"booked"`, `"out"`, `"late"`, `"back"`, `"cancelled"` | yes |   |   |
| `loan.outAt` | string | yes |   |   |
| `loan.due` | string or null | yes |   | Null: kept until it is given up |
| `loan.each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `loan.paidTo` | string or null | yes |   |   |
| `loan.price` | number | yes |   |   |
| `loan.notBack` | number or null | yes |   | What may be charged when it isn't brought back |
| `loan.charged` | number or null | yes |   | What was charged for it already |
| `loan.shared` | boolean | yes |   |   |
| `loan.location` | string or null | yes |   |   |

### hireChoices

What is free to lend now at the desk, for one person: each thing with how many are left, which ones, what each way of having it costs them and when it would be due back. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:lend` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 |   |
| `location` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hires` | array of object | yes |   |   |
| `hires[].id` | string | yes |   |   |
| `hires[].name` | string | yes |   |   |
| `hires[].description` | string or null | yes |   |   |
| `hires[].picture` | object or null | yes |   |   |
| `hires[].picture.media` | string | yes |   |   |
| `hires[].picture.alt` | string | yes |   |   |
| `hires[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `hires[].ways` | array of object | yes |   |   |
| `hires[].ways[].each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `hires[].ways[].price` | number | yes |   |   |
| `hires[].ways[].full` | number | yes |   |   |
| `hires[].left` | number | yes |   |   |
| `hires[].dueBack` | string | yes |   |   |
| `hires[].units` | array of object | yes |   |   |
| `hires[].units[].id` | string | yes |   |   |
| `hires[].units[].name` | string | yes |   |   |
| `hires[].units[].size` | string or null | yes |   |   |
| `hires[].units[].left` | number | yes |   |   |
| `hires[].units[].place` | string or null | yes |   | Which location it is at; null where there is one |
| `currency` | string or null | yes |   |   |

### myHires

A signed-in customer's own: what they have on hire or kept for a booking, with when it is due back, and what they can take themselves, such as a free locker, with its price for them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mine` | array of object | yes |   |   |
| `mine[].id` | string | yes |   |   |
| `mine[].name` | string | yes |   |   |
| `mine[].hire` | string | yes |   |   |
| `mine[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `mine[].state` | `"booked"`, `"out"`, `"late"` | yes |   |   |
| `mine[].outAt` | string | yes |   |   |
| `mine[].due` | string or null | yes |   | Null: theirs until they give it up |
| `mine[].each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `mine[].paidTo` | string or null | yes |   |   |
| `mine[].price` | number | yes |   |   |
| `open` | array of object | yes |   |   |
| `open[].id` | string | yes |   |   |
| `open[].name` | string | yes |   |   |
| `open[].description` | string or null | yes |   |   |
| `open[].picture` | object or null | yes |   |   |
| `open[].picture.media` | string | yes |   |   |
| `open[].picture.alt` | string | yes |   |   |
| `open[].kind` | `"gear"`, `"locker"` | yes |   |   |
| `open[].ways` | array of object | yes |   |   |
| `open[].ways[].each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `open[].ways[].price` | number | yes |   |   |
| `open[].ways[].full` | number | yes |   |   |
| `open[].left` | number | yes |   |   |
| `open[].dueBack` | string | yes |   |   |
| `open[].units` | array of object | yes |   |   |
| `open[].units[].id` | string | yes |   |   |
| `open[].units[].name` | string | yes |   |   |
| `open[].units[].size` | string or null | yes |   |   |
| `open[].units[].left` | number | yes |   |   |
| `open[].units[].place` | string or null | yes |   | Which location it is at; null where there is one |
| `currency` | string or null | yes |   |   |
| `timezone` | string or null | yes |   |   |

### takeOne

Take something to hire, such as a locker, for the signed-in customer: one they were shown as free (myHires). What it costs goes on their next payment. A week or a month goes on until they give it up.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hire` | string | yes | min length 1, max length 64 |   |
| `each` | `"once"`, `"week"`, `"month"` | yes |   |   |
| `unit` | string |   | min length 1, max length 64 | Which one; left out, any that is free at their own location |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |

### giveUp

Give up a locker or anything else the signed-in customer keeps by the week or month. Nothing more is charged, and what they paid already stays paid. A locker is free for others at once. Gear is theirs to bring back, by `due`, when what they paid for ends.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `due` | string or null | yes |   | When to bring it back; null for a locker |

### shelf

What the shop sells, one row for each version of each published item: its price, and when it is counted how many there are, how many somebody is paying for, and whether it is low. With `location`, what that location has. For the desk's sale and the Count screen. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `shop:read`, `shop:stock` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 |   |
| `sale` | boolean |   |   | Only what is sold in person, for a sale at the desk |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `rows` | array of object | yes |   |   |
| `rows[].id` | string | yes |   | The variant: what order.quote, order.start and stock.count take |
| `rows[].name` | string | yes |   |   |
| `rows[].itemId` | string | yes |   |   |
| `rows[].item` | string | yes |   |   |
| `rows[].category` | string or null | yes |   |   |
| `rows[].picture` | object or null | yes |   |   |
| `rows[].picture.media` | string | yes |   |   |
| `rows[].picture.alt` | string | yes |   |   |
| `rows[].version` | string or null | yes |   | Large / Black; null for an item with one version |
| `rows[].barcode` | string or null | yes |   |   |
| `rows[].price` | number or null | yes |   |   |
| `rows[].whereSold` | `"both"`, `"online"`, `"in_person"` | yes |   |   |
| `rows[].counted` | boolean | yes |   |   |
| `rows[].onHand` | number or null | yes |   | How many there are, here when a location was asked for |
| `rows[].held` | number or null | yes |   | How many somebody is paying for now |
| `rows[].available` | number or null | yes |   |   |
| `rows[].soldOut` | boolean | yes |   | Counted, and none are left to sell |
| `rows[].tellAt` | number or null | yes |   | Staff are told at this many left |
| `rows[].low` | boolean | yes |   |   |
| `rows[].waiting` | number | yes |   | How many people asked to be told when it is back |
| `rows[].correct` | object or null | yes |   | What stock.adjust takes to correct the count shown |
| `rows[].correct.object` | string | yes |   |   |
| `rows[].correct.id` | string | yes |   |   |
| `rows[].correct.place` | string or null | yes |   |   |
| `currency` | string or null | yes |   |   |
| `takeNow` | string or null | yes |   | With `sale`: the "Take it now" option an order made at the desk names |

### tellMe

Tell the signed-in customer when something sold out is back, or stop. They are told once, and nothing is kept for them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variant` | string | yes | min length 1, max length 64 |   |
| `on` | boolean | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |

### wantedMine

What the signed-in customer asked to be told about when it is back. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variants` | array of string | yes |   |   |

## Automations

### toldBackInStock

**Tell people it is back in stock.** When something sold out is back, tells each customer who asked. Routine message: Back in stock.

|  |  |
| --- | --- |
| Trigger | fieldChanged on shop.wanted, field state |
| Steps | `tell` Tell the customer |
| Gatekeepers | `email-send` |

### orderReady

**Tell people their order is ready.** When staff mark an order ready to collect, tells whoever bought it. Routine message: Ready to collect.

|  |  |
| --- | --- |
| Trigger | fieldChanged on shop.shipment, field state |
| Steps | `tell` Tell the buyer |
| Gatekeepers | `email-send` |

### hireLate

**Ask for something hired back.** When something hired is an hour late, asks whoever has it to bring it back. Once for each time it is due. Routine message: Hire not given back.

|  |  |
| --- | --- |
| Trigger | fieldChanged on shop.loan, field state |
| Steps | `tell` Tell the customer; `remember` Remember they were told |
| Gatekeepers | `email-send` |

## Prices for some plans

The price for people on a plan can be for the plans chosen, not all of them. On only while [memberships](/packs/memberships/) is installed and on.

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `shopOverview` |   | 6 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`query.sql`](/reference/operations/query/#querysql)
- [`public.list`](/reference/operations/public/#publiclist)
- [`stock.get`](/reference/operations/stock/#stockget)
- [`lend.options`](/reference/operations/lend/#lendoptions)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`person.list`](/reference/operations/person/#personlist)

Host modules it asks for: `ops`, `routine-mail`, `email-send`.
