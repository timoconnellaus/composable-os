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
| `variants[].onHand` | number | yes |   | On the shelf now: opening, received and returned, less sold |
| `variants[].held` | number | yes |   | Held by orders being paid for |
| `variants[].available` | number | yes |   | On hand less held: what can still be sold |
| `variants[].reorderAt` | number or null | yes |   |   |
| `variants[].reorderQty` | number or null | yes |   |   |
| `variants[].low` | boolean | yes |   | On hand is at or below the reorder level |
| `variants[].supplierId` | string or null | yes |   |   |
| `variants[].supplier` | string or null | yes |   |   |
| `truncated` | boolean | yes |   |   |

### shipmentsToSend

What paid online orders have left to do: shipments to pack, packed ones to send or have ready, and those waiting to be collected, oldest first, with the buyer's name, the kind (post or collect), where to collect, the courier and tracking reference, when each started waiting, and the goods in its order to pack (name, quantity and the item's picture). Read-only.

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
| `shipments[].courier` | string or null | yes |   | Who carries it, once sent |
| `shipments[].tracking` | string or null | yes |   |   |
| `shipments[].collectAt` | string or null | yes |   |   |
| `shipments[].buyerId` | string or null | yes |   |   |
| `shipments[].buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipments[].createdAt` | string or null | yes |   |   |
| `shipments[].waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipments[].lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipments[].lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipments[].lines[].quantity` | number | yes |   |   |
| `shipments[].lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipments[].lines[].picture.media` | string | yes |   |   |
| `shipments[].lines[].picture.alt` | string | yes |   |   |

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
| `shipment.courier` | string or null | yes |   | Who carries it, once sent |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |
| `shipment.waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipment.lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipment.lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipment.lines[].quantity` | number | yes |   |   |
| `shipment.lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipment.lines[].picture.media` | string | yes |   |   |
| `shipment.lines[].picture.alt` | string | yes |   |   |

### undoPacked

Take back 'packed' on a shipment marked packed by mistake: it is to pack again. Only a packed shipment; one already sent, ready or collected is not changed, and the answer says what it is now.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `shop:fulfil` |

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
| `shipment.courier` | string or null | yes |   | Who carries it, once sent |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |
| `shipment.waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipment.lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipment.lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipment.lines[].quantity` | number | yes |   |   |
| `shipment.lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipment.lines[].picture.media` | string | yes |   |   |
| `shipment.lines[].picture.alt` | string | yes |   |   |

### markSent

Mark a posted shipment sent, with the courier and the tracking reference if there are any. It cannot be undone. The buyer sees the state, the courier and the reference on their own shipments.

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
| `courier` | string |   | max length 80 | Who carries it: Australia Post |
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
| `shipment.courier` | string or null | yes |   | Who carries it, once sent |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |
| `shipment.waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipment.lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipment.lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipment.lines[].quantity` | number | yes |   |   |
| `shipment.lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipment.lines[].picture.media` | string | yes |   |   |
| `shipment.lines[].picture.alt` | string | yes |   |   |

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
| `shipment.courier` | string or null | yes |   | Who carries it, once sent |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |
| `shipment.waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipment.lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipment.lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipment.lines[].quantity` | number | yes |   |   |
| `shipment.lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipment.lines[].picture.media` | string | yes |   |   |
| `shipment.lines[].picture.alt` | string | yes |   |   |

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
| `shipment.courier` | string or null | yes |   | Who carries it, once sent |
| `shipment.tracking` | string or null | yes |   |   |
| `shipment.collectAt` | string or null | yes |   |   |
| `shipment.buyerId` | string or null | yes |   |   |
| `shipment.buyer` | string or null | yes |   | The buyer's name, if they are a Person |
| `shipment.createdAt` | string or null | yes |   |   |
| `shipment.waitingSince` | string or null | yes |   | When it started waiting: when the order was paid and the shipment made |
| `shipment.lines` | array of object | yes |   | The goods in its order, to pack: empty when the order cannot be read |
| `shipment.lines[].name` | string | yes |   | What was bought, as the order line reads |
| `shipment.lines[].quantity` | number | yes |   |   |
| `shipment.lines[].picture` | object or null | yes |   | The item's first picture (the media library's id), if it has one |
| `shipment.lines[].picture.media` | string | yes |   |   |
| `shipment.lines[].picture.alt` | string | yes |   |   |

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

The ways an online order can reach its buyer, for a checkout's choice: each active post option (its price, free over an amount, the countries it posts to) and each collect option (where to collect). Take it now is for buying at the gym, not here. Prices are in the major unit of `currency`, shown as set: order.quote prices the order with the option chosen, and the host refuses an option that is off or does not post to the address. Read-only.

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

## Automations

None.

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `shopOverview` |   | 6 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`query.sql`](/reference/operations/query/#querysql)
- [`public.list`](/reference/operations/public/#publiclist)
- [`stock.get`](/reference/operations/stock/#stockget)
- [`order.get`](/reference/operations/order/#orderget)

Host modules it asks for: `ops`.
