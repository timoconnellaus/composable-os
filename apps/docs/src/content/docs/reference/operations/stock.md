---
title: "stock.* operations"
description: "The core operations named stock.*"
sidebar:
  label: "stock"
editUrl: false
---

## stock.adjust

Corrects how many of a record there are, by a signed quantity with a reason (found two more, one broken in the stockroom). Written in the ledger as `adjusted`, at the place named for a thing kept in several. Refused when it would leave fewer on hand than unpaid orders hold, or take more from a place than it holds, with the numbers. Not for deliveries, counts or write-offs, which are records of their own. Needs stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.

|  |  |
| --- | --- |
| Permission | `stock:adjust` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `place` | string |   | min length 1, max length 63 | For a thing kept in several places: the id of the place's record (the warehouse, a van). Needed there; left out where there is one place |
| `quantity` | integer | yes | ≥ -1000000, ≤ 1000000 | Signed: positive adds, negative removes |
| `reason` | string | yes | min length 1, max length 500 | Why: kept in the ledger |
| `expected` | integer |   | ≥ 0, ≤ 10000000 | How many the caller last saw at that place. Given, the call is refused (stock_changed, with how many there are now) when the number has changed since, so a total typed over an old number never lands on a new one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `movementId` | string | yes |   |   |
| `onHand` | number | yes |   | On hand once the movement is written |

## stock.count

Starts or stops counting one thing that is sold. A thing nobody counts is always in stock and its sales write nothing in the ledger. Starting takes how many are there now; from then on it sells out. Stopping forgets the count (the ledger keeps what moved), and ends counting it as another record. Counted already, or not counted already, it changes nothing: correct a count with stock.adjust. Needs stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.

|  |  |
| --- | --- |
| Permission | `stock:adjust` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `counted` | boolean | yes |   |   |
| `onHand` | integer |   | ≥ 0, ≤ 1000000, default `0` | How many there are now, when counting starts |
| `at` | array of object |   | at least 1, at most 100 | Instead of onHand, how many each location has: it is then counted as a thing of the pack that keeps stock at places (stock.countAs), made with a place for each location |
| `at[].location` | string | yes | min length 1, max length 64 |   |
| `at[].onHand` | integer | yes | ≥ 0, ≤ 1000000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `counted` | boolean | yes |   |   |
| `onHand` | number or null | yes |   | Null while nobody counts it |

## stock.countAs

Counts a thing sold as a record kept in several places, so there is one number for both: a shop's variant that is also a part in the store and on the vans. Its sales then come off that record, first at the place named, then wherever most is held, and buyers are told of the total. What it has on hand moves there, to the place named. Its own opening stock and corrections are refused from then on: they are made on that record. Several things may be counted as one record. Called again with another place, only the place sales come off first changes. With `as: null` it is counted by itself again, starting at none: what was there stays with the other record. Refused while an unpaid order holds any. Needs stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.

|  |  |
| --- | --- |
| Permission | `stock:adjust` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `as` | object or null | yes |   | The record it is counted as; null to count it by itself again |
| `as.object` | string | yes | min length 1, max length 80 | An object whose stock is kept in places |
| `as.id` | string | yes | min length 1, max length 63 |   |
| `place` | string |   | min length 1, max length 63 | The id of the place's record its sales come off first (the shop's own shelf), and where what it has on hand goes. Needed with `as` |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `countedAs` | object or null | yes |   | What it is counted as now |
| `countedAs.object` | string | yes |   |   |
| `countedAs.id` | string | yes |   |   |
| `countedAs.soldFrom` | string | yes |   |   |
| `moved` | number | yes |   | How many moved to the record it is counted as |

## stock.get

How many of a thing in stock there are (a variant of an item in a shop). Staff get on hand (sold ones gone), held (by orders being paid for), available (on hand less held) and the reorder level, and the last five movements. A thing counted as another record (stock.countAs) has that record's numbers, and countedAs names it. Customers and the public get only what the object shows: in stock or sold out, a low-stock warning, or the number available. Read-only; holds nothing.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `location` | string |   | min length 1, max length 64 | What one location has, for a thing kept in places that are at locations: available is then no more than its places hold |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `status` | `"in_stock"`, `"low"`, `"sold_out"` | yes |   | `low` only when the object shows a low-stock warning and few are left |
| `counted` | boolean |   |   | Staff only: false for a thing nobody counts, which is always in stock |
| `available` | number |   |   | How many can be bought now. Shown to outsiders only when `show` allows |
| `onHand` | number |   |   | Staff only: how many there are, sold ones gone |
| `held` | number |   |   | Staff only: how many unpaid orders hold |
| `reorderAt` | number or null |   |   |   |
| `reorderQty` | number or null |   |   |   |
| `atReorderLevel` | boolean |   |   |   |
| `show` | `"exact"`, `"low"`, `"availability"` |   |   |   |
| `lowAt` | number or null |   |   |   |
| `places` | array of object |   |   | Staff only, for a thing kept in several places: how many each place holds, by the place's record id; a place holding none is left out |
| `places[].place` | string | yes |   |   |
| `places[].onHand` | number | yes |   |   |
| `here` | object |   |   | Staff only: what stock.adjust takes to correct it (at the location asked for), and how many are there. Left out when nobody counts it, or it is not kept at that location |
| `here.object` | string | yes |   |   |
| `here.id` | string | yes |   |   |
| `here.place` | string or null | yes |   |   |
| `here.onHand` | number | yes |   |   |
| `recent` | array of object |   |   | Staff only: the last five movements, newest first; the rest is stock.movements |
| `recent[].id` | string | yes |   |   |
| `recent[].kind` | string | yes |   |   |
| `recent[].quantity` | number | yes |   |   |
| `recent[].place` | string | yes |   |   |
| `recent[].at` | string | yes |   |   |
| `recent[].note` | string or null | yes |   |   |
| `countedAs` | object |   |   | Staff only, for a thing sold that is counted as another record (stock.countAs): that record, whose numbers, places and movements these are, and the place sales come off first |
| `countedAs.object` | string | yes |   |   |
| `countedAs.id` | string | yes |   |   |
| `countedAs.soldFrom` | string | yes |   |   |

## stock.levels

What one place holds of a thing kept in several places (a van's parts): each record of the object the place holds any of, with how many, by record id. With ids, only those records (one the place holds none of is left out). At most 500 a call; pass nextCursor back as after for the rest. Staff only. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `place` | string | yes | min length 1, max length 63 | The id of the place's record |
| `ids` | array of string |   | at least 1, at most 500 |   |
| `limit` | integer |   | ≥ 1, ≤ 500, default `200` |   |
| `after` | string |   | max length 63 | nextCursor of the last page |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `place` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].onHand` | number | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

## stock.movements

The stock ledger of one record, newest first: every movement with its kind (opening, received, sold, returned, written_off, counted, adjusted, used, moved_out, moved_in), signed quantity, place, what made it (an order line, a record or a person), who and when. With place, only that place's movements. Movements are never changed or deleted. A thing counted as another record (stock.countAs) keeps only those from before: read that record's for the rest. Staff only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `place` | string |   | min length 1, max length 63 | Only the movements at this place |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |
| `before` | string |   | max length 64 | A movement id from the last page: the movements older than it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].place` | string | yes |   |   |
| `items[].quantity` | number | yes |   | Signed: in is positive, out negative |
| `items[].kind` | `"opening"`, `"received"`, `"sold"`, `"returned"`, `"written_off"`, `"counted"`, `"adjusted"`, `"used"`, `"moved_out"`, `"moved_in"` | yes |   |   |
| `items[].sourceType` | string | yes |   |   |
| `items[].sourceId` | string | yes |   |   |
| `items[].by` | string or null | yes |   | The staff account; null when the host made it |
| `items[].at` | string | yes |   |   |
| `items[].note` | string or null | yes |   |   |
| `items[].unitCost` | number or null | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

## stock.opening

Records a record's opening stock: how many there are when it is first counted (also by an import). Once per record, or once at each place for a thing kept in several (name the place); a later change is stock.adjust, a delivery a receipt. Written in the ledger as `opening`. Needs stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.

|  |  |
| --- | --- |
| Permission | `stock:adjust` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 80 | An extension object that declares stock |
| `id` | string | yes | min length 1, max length 64 |   |
| `place` | string |   | min length 1, max length 63 | For a thing kept in several places: the id of the place's record (the warehouse, a van). Needed there; left out where there is one place |
| `quantity` | integer | yes | ≥ 1, ≤ 1000000 |   |
| `note` | string |   | max length 500 |   |
| `expected` | integer |   | ≥ 0, ≤ 10000000 | How many the caller last saw at that place. Given, the call is refused (stock_changed, with how many there are now) when the number has changed since, so a total typed over an old number never lands on a new one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes |   |   |
| `id` | string | yes |   |   |
| `movementId` | string | yes |   |   |
| `onHand` | number | yes |   | On hand once the movement is written |

## stock.return

Puts back on the shelf what somebody brought back from an order: some or all of one line, up to what it sold less what came back already. Written in the ledger as `returned`, at the place it was sold from unless another is named. It moves no money: a refund is order.refund. What is broken is not put back. Needs stock:adjust. An assistant's or MCP client's call always waits for a person who holds it too.

|  |  |
| --- | --- |
| Permission | `stock:adjust` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `order` | string | yes | min length 1, max length 64 |   |
| `line` | string | yes | min length 1, max length 64 | The order line's id |
| `quantity` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `place` | string |   | min length 1, max length 63 | For a thing kept in several places: the id of the place's record (the warehouse, a van). Needed there; left out where there is one place |
| `note` | string |   | max length 500 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `movementId` | string | yes |   |   |
| `returned` | number | yes |   | How many of the line have come back in all |
| `left` | number | yes |   | How many more of it could |
