---
title: "Stock: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.stockkeeping.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### places

The stock places in use (the warehouse, each van), by name: each with the stocktake of it that is not finished, if there is one, and when its last stocktake finished. For choosing the place to count. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `places` | array of object | yes |   |   |
| `places[].id` | string | yes |   |   |
| `places[].name` | string or null | yes |   |   |
| `places[].kind` | string or null | yes |   |   |
| `places[].stocktakeId` | string or null | yes |   | The stocktake of it being counted |
| `places[].lastFinishedAt` | string or null | yes |   | When its last stocktake finished |

### stockList

Every part in use with how many each stock place holds and the total, by name: the business's stock at a glance. With search, the parts whose name contains it. The numbers are the host's, from the stock ledger. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `search` | string |   | min length 2, max length 80 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `places` | array of object | yes |   |   |
| `places[].id` | string | yes |   |   |
| `places[].name` | string or null | yes |   |   |
| `parts` | array of object | yes |   |   |
| `parts[].partId` | string | yes |   |   |
| `parts[].name` | string or null | yes |   |   |
| `parts[].code` | string or null | yes |   |   |
| `parts[].unit` | string or null | yes |   |   |
| `parts[].total` | number | yes |   | In all places |
| `parts[].at` | array of object | yes |   | Each place that holds any, in the order of places |
| `parts[].at[].placeId` | string | yes |   |   |
| `parts[].at[].onHand` | number | yes |   |   |
| `truncated` | boolean | yes |   | There are more parts than one call answers: search |
| `morePlaces` | boolean | yes |   | There are more places than one call answers for: the totals leave them out |

### stockAt

What one stock place (the warehouse, a van) holds: each part it holds any of, with how many, 200 a page. With search, the parts whose name contains it, held there or not. The numbers are the host's, from the stock ledger. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |
| `search` | string |   | min length 2, max length 80 | Part of a part's name: finds parts the place holds none of too |
| `after` | string |   | max length 63 | nextCursor of the last page |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `place` | object | yes |   |   |
| `place.id` | string | yes |   |   |
| `place.name` | string or null | yes |   |   |
| `parts` | array of object | yes |   |   |
| `parts[].partId` | string | yes |   |   |
| `parts[].name` | string or null | yes |   |   |
| `parts[].code` | string or null | yes |   |   |
| `parts[].unit` | string or null | yes |   | What one of it is ("Rolls"); null: each |
| `parts[].onHand` | number | yes |   | What this place holds |
| `nextCursor` | string or null | yes |   |   |

### stocktakes

The stocktakes, newest first: each with its place, whether it is being counted or finished, who started and finished it and when, and whether its finish was undone. Narrow it with placeId or state. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string |   | min length 1, max length 64 |   |
| `state` | `"counting"`, `"finished"` |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakes` | array of object | yes |   |   |
| `stocktakes[].id` | string | yes |   |   |
| `stocktakes[].place` | object | yes |   |   |
| `stocktakes[].place.id` | string | yes |   |   |
| `stocktakes[].place.name` | string or null | yes |   |   |
| `stocktakes[].state` | `"counting"`, `"finished"` | yes |   |   |
| `stocktakes[].startedBy` | string or null | yes |   |   |
| `stocktakes[].startedByName` | string or null | yes |   |   |
| `stocktakes[].startedAt` | string or null | yes |   |   |
| `stocktakes[].finishedBy` | string or null | yes |   |   |
| `stocktakes[].finishedByName` | string or null | yes |   |   |
| `stocktakes[].finishedAt` | string or null | yes |   |   |
| `stocktakes[].undone` | boolean | yes |   | Its finish was undone: the place was put back |
| `stocktakes[].continues` | string or null | yes |   | The undone stocktake whose counts this carries on |
| `stocktakes[].partsCounted` | number | yes |   | Parts with a count |
| `stocktakes[].partsLeft` | number or null | yes |   | While it is counted: parts the place holds that nobody has counted. Else null |
| `stocktakes[].differences` | number or null | yes |   | Once finished: parts counted above or below what was recorded. Else null |

### stocktake

One stocktake: its place and state, every part counted (counted, what the place held, what moved since and the difference), the parts the place holds that nobody has counted, how many are short and over, and until when a finish can be undone. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `place` | object | yes |   |   |
| `place.id` | string | yes |   |   |
| `place.name` | string or null | yes |   |   |
| `state` | `"counting"`, `"finished"` | yes |   |   |
| `startedBy` | string or null | yes |   |   |
| `startedByName` | string or null | yes |   |   |
| `startedAt` | string or null | yes |   |   |
| `finishedBy` | string or null | yes |   |   |
| `finishedByName` | string or null | yes |   |   |
| `finishedAt` | string or null | yes |   |   |
| `undone` | boolean | yes |   | Its finish was undone: the place was put back |
| `continues` | string or null | yes |   | The undone stocktake whose counts this carries on |
| `partsCounted` | number | yes |   | Parts with a count |
| `partsLeft` | number or null | yes |   | While it is counted: parts the place holds that nobody has counted. Else null |
| `differences` | number or null | yes |   | Once finished: parts counted above or below what was recorded. Else null |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].code` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].counted` | number | yes |   |   |
| `lines[].recorded` | number | yes |   | What the place held when the part was counted |
| `lines[].moved` | number | yes |   | What came on or off the place after the part was counted |
| `lines[].final` | number | yes |   | Counted with what moved since: what finishing sets the place to |
| `lines[].difference` | number | yes |   | Counted less recorded: negative is short, positive is over |
| `lines[].countedBy` | string or null | yes |   |   |
| `lines[].countedByName` | string or null | yes |   |   |
| `lines[].countedAt` | string or null | yes |   |   |
| `lines[].firstCountedByName` | string or null | yes |   | Who counted it first, when someone else counted it again |
| `notCounted` | array of object | yes |   | Parts the place holds that nobody has counted: left as recorded |
| `notCounted[].partId` | string | yes |   |   |
| `notCounted[].name` | string or null | yes |   |   |
| `notCounted[].code` | string or null | yes |   |   |
| `notCounted[].unit` | string or null | yes |   | What one of it is ("Rolls"); null: each |
| `notCounted[].onHand` | number | yes |   | What this place holds |
| `short` | number | yes |   | Parts counted below what was recorded |
| `over` | number | yes |   | Parts counted above what was recorded |
| `undoUntil` | string or null | yes |   | Until when the finish can be undone; null: it cannot |

### startStocktake

Starts a stocktake of one stock place (the warehouse, a van). A place has one stocktake not finished at a time: a second is refused, naming who started the first and when. Changes no stock: counting and finishing do the rest. A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |
| `requestId` | string |   | min length 8, max length 64 | A key made once for this start and sent again on a retry |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes |   |   |

### count

Enters how many of one part were counted in a stocktake that is being counted. Counting a part again replaces its count. Safe to send twice (countId), and of two counts of one part the later by countedAt is kept. Changes no stock until the stocktake is finished. Refused once the stocktake is finished.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes | min length 1, max length 64 |   |
| `partId` | string | yes | min length 1, max length 64 |   |
| `counted` | integer | yes | ≥ 0, ≤ 1000000 | Whole units, zero or more |
| `countId` | string | yes | min length 8, max length 64 | A key made once for this count where it was entered: sent again, nothing changes |
| `countedAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it was counted, on the phone's clock. Left out: now. Of two the later is kept |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `line` | object | yes |   |   |
| `line.id` | string | yes |   |   |
| `line.partId` | string | yes |   |   |
| `line.name` | string or null | yes |   |   |
| `line.code` | string or null | yes |   |   |
| `line.unit` | string or null | yes |   |   |
| `line.counted` | number | yes |   |   |
| `line.recorded` | number | yes |   | What the place held when the part was counted |
| `line.moved` | number | yes |   | What came on or off the place after the part was counted |
| `line.final` | number | yes |   | Counted with what moved since: what finishing sets the place to |
| `line.difference` | number | yes |   | Counted less recorded: negative is short, positive is over |
| `line.countedBy` | string or null | yes |   |   |
| `line.countedByName` | string or null | yes |   |   |
| `line.countedAt` | string or null | yes |   |   |
| `line.firstCountedByName` | string or null | yes |   | Who counted it first, when someone else counted it again |
| `kept` | `"this"`, `"same"`, `"later"` | yes |   | this: the count was kept. same: it was sent before. later: a later count of the part was already kept, so this one was not |

### finishStocktake

Finishes a stocktake: the place's stock becomes what was counted, one ledger row for each part that differs, and nothing else can be counted in it. A part used after it was counted ends at counted less what was used. Parts nobody counted are left as recorded. Can be undone for a short while (undoFinish). A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `place` | object | yes |   |   |
| `place.id` | string | yes |   |   |
| `place.name` | string or null | yes |   |   |
| `state` | `"counting"`, `"finished"` | yes |   |   |
| `startedBy` | string or null | yes |   |   |
| `startedByName` | string or null | yes |   |   |
| `startedAt` | string or null | yes |   |   |
| `finishedBy` | string or null | yes |   |   |
| `finishedByName` | string or null | yes |   |   |
| `finishedAt` | string or null | yes |   |   |
| `undone` | boolean | yes |   | Its finish was undone: the place was put back |
| `continues` | string or null | yes |   | The undone stocktake whose counts this carries on |
| `partsCounted` | number | yes |   | Parts with a count |
| `partsLeft` | number or null | yes |   | While it is counted: parts the place holds that nobody has counted. Else null |
| `differences` | number or null | yes |   | Once finished: parts counted above or below what was recorded. Else null |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].code` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].counted` | number | yes |   |   |
| `lines[].recorded` | number | yes |   | What the place held when the part was counted |
| `lines[].moved` | number | yes |   | What came on or off the place after the part was counted |
| `lines[].final` | number | yes |   | Counted with what moved since: what finishing sets the place to |
| `lines[].difference` | number | yes |   | Counted less recorded: negative is short, positive is over |
| `lines[].countedBy` | string or null | yes |   |   |
| `lines[].countedByName` | string or null | yes |   |   |
| `lines[].countedAt` | string or null | yes |   |   |
| `lines[].firstCountedByName` | string or null | yes |   | Who counted it first, when someone else counted it again |
| `notCounted` | array of object | yes |   | Parts the place holds that nobody has counted: left as recorded |
| `notCounted[].partId` | string | yes |   |   |
| `notCounted[].name` | string or null | yes |   |   |
| `notCounted[].code` | string or null | yes |   |   |
| `notCounted[].unit` | string or null | yes |   | What one of it is ("Rolls"); null: each |
| `notCounted[].onHand` | number | yes |   | What this place holds |
| `short` | number | yes |   | Parts counted below what was recorded |
| `over` | number | yes |   | Parts counted above what was recorded |
| `undoUntil` | string or null | yes |   | Until when the finish can be undone; null: it cannot |

### undoFinish

Undoes a stocktake's finish, within 10 minutes of it: the place goes back to what it held before, by ledger rows of their own (nothing in the ledger is changed), and a new stocktake of the place opens with the same counts to carry on from. Refused when a part has been used since so the place cannot go back, or another stocktake of the place has started. A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes |   | The new stocktake, being counted |

### myPlaces

The stock places you hold (your van), each with the stocktake of it that is not finished, if there is one. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |
| Staff | every staff account (`anyStaff`) |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `places` | array of object | yes |   |   |
| `places[].id` | string | yes |   |   |
| `places[].name` | string or null | yes |   |   |
| `places[].kind` | string or null | yes |   |   |
| `places[].stocktakeId` | string or null | yes |   | The stocktake of it being counted |

### myStockAt

What a stock place you hold (your van) has in it: each part with how many. Refused for a place you do not hold. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |
| Staff | every staff account (`anyStaff`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |
| `search` | string |   | min length 2, max length 80 | Part of a part's name: finds parts the place holds none of too |
| `after` | string |   | max length 63 | nextCursor of the last page |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `place` | object | yes |   |   |
| `place.id` | string | yes |   |   |
| `place.name` | string or null | yes |   |   |
| `parts` | array of object | yes |   |   |
| `parts[].partId` | string | yes |   |   |
| `parts[].name` | string or null | yes |   |   |
| `parts[].code` | string or null | yes |   |   |
| `parts[].unit` | string or null | yes |   | What one of it is ("Rolls"); null: each |
| `parts[].onHand` | number | yes |   | What this place holds |
| `nextCursor` | string or null | yes |   |   |

### myStocktake

The stocktake being counted at a place you hold (your van), with what is counted and what is not; null when none is open. Refused for a place you do not hold. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |
| Staff | every staff account (`anyStaff`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktake` | object or null | yes |   |   |
| `stocktake.id` | string | yes |   |   |
| `stocktake.place` | object | yes |   |   |
| `stocktake.place.id` | string | yes |   |   |
| `stocktake.place.name` | string or null | yes |   |   |
| `stocktake.state` | `"counting"`, `"finished"` | yes |   |   |
| `stocktake.startedBy` | string or null | yes |   |   |
| `stocktake.startedByName` | string or null | yes |   |   |
| `stocktake.startedAt` | string or null | yes |   |   |
| `stocktake.finishedBy` | string or null | yes |   |   |
| `stocktake.finishedByName` | string or null | yes |   |   |
| `stocktake.finishedAt` | string or null | yes |   |   |
| `stocktake.undone` | boolean | yes |   | Its finish was undone: the place was put back |
| `stocktake.continues` | string or null | yes |   | The undone stocktake whose counts this carries on |
| `stocktake.partsCounted` | number | yes |   | Parts with a count |
| `stocktake.partsLeft` | number or null | yes |   | While it is counted: parts the place holds that nobody has counted. Else null |
| `stocktake.differences` | number or null | yes |   | Once finished: parts counted above or below what was recorded. Else null |
| `stocktake.lines` | array of object | yes |   |   |
| `stocktake.lines[].id` | string | yes |   |   |
| `stocktake.lines[].partId` | string | yes |   |   |
| `stocktake.lines[].name` | string or null | yes |   |   |
| `stocktake.lines[].code` | string or null | yes |   |   |
| `stocktake.lines[].unit` | string or null | yes |   |   |
| `stocktake.lines[].counted` | number | yes |   |   |
| `stocktake.lines[].recorded` | number | yes |   | What the place held when the part was counted |
| `stocktake.lines[].moved` | number | yes |   | What came on or off the place after the part was counted |
| `stocktake.lines[].final` | number | yes |   | Counted with what moved since: what finishing sets the place to |
| `stocktake.lines[].difference` | number | yes |   | Counted less recorded: negative is short, positive is over |
| `stocktake.lines[].countedBy` | string or null | yes |   |   |
| `stocktake.lines[].countedByName` | string or null | yes |   |   |
| `stocktake.lines[].countedAt` | string or null | yes |   |   |
| `stocktake.lines[].firstCountedByName` | string or null | yes |   | Who counted it first, when someone else counted it again |
| `stocktake.notCounted` | array of object | yes |   | Parts the place holds that nobody has counted: left as recorded |
| `stocktake.notCounted[].partId` | string | yes |   |   |
| `stocktake.notCounted[].name` | string or null | yes |   |   |
| `stocktake.notCounted[].code` | string or null | yes |   |   |
| `stocktake.notCounted[].unit` | string or null | yes |   | What one of it is ("Rolls"); null: each |
| `stocktake.notCounted[].onHand` | number | yes |   | What this place holds |
| `stocktake.short` | number | yes |   | Parts counted below what was recorded |
| `stocktake.over` | number | yes |   | Parts counted above what was recorded |
| `stocktake.undoUntil` | string or null | yes |   | Until when the finish can be undone; null: it cannot |

### countMine

Enters how many of one part you counted in the stocktake of a place you hold (your van). As count: safe to send twice, the later count kept. Refused for a place you do not hold and once the stocktake is finished. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |
| Staff | every staff account (`anyStaff`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stocktakeId` | string | yes | min length 1, max length 64 |   |
| `partId` | string | yes | min length 1, max length 64 |   |
| `counted` | integer | yes | ≥ 0, ≤ 1000000 | Whole units, zero or more |
| `countId` | string | yes | min length 8, max length 64 | A key made once for this count where it was entered: sent again, nothing changes |
| `countedAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it was counted, on the phone's clock. Left out: now. Of two the later is kept |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `line` | object | yes |   |   |
| `line.id` | string | yes |   |   |
| `line.partId` | string | yes |   |   |
| `line.name` | string or null | yes |   |   |
| `line.code` | string or null | yes |   |   |
| `line.unit` | string or null | yes |   |   |
| `line.counted` | number | yes |   |   |
| `line.recorded` | number | yes |   | What the place held when the part was counted |
| `line.moved` | number | yes |   | What came on or off the place after the part was counted |
| `line.final` | number | yes |   | Counted with what moved since: what finishing sets the place to |
| `line.difference` | number | yes |   | Counted less recorded: negative is short, positive is over |
| `line.countedBy` | string or null | yes |   |   |
| `line.countedByName` | string or null | yes |   |   |
| `line.countedAt` | string or null | yes |   |   |
| `line.firstCountedByName` | string or null | yes |   | Who counted it first, when someone else counted it again |
| `kept` | `"this"`, `"same"`, `"later"` | yes |   | this: the count was kept. same: it was sent before. later: a later count of the part was already kept, so this one was not |

### useMine

Takes some of one part off a stock place you hold (your van) because you used it: the host takes it off the place as the use is made. usedOn says what it was used on, in words (a job's address). Refused for a place you do not hold, and for more than the place has. Safe to send twice (requestId): a use already made is answered as it was made, so read quantity, which is what came off the place. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |
| `partId` | string | yes | min length 1, max length 64 |   |
| `quantity` | integer | yes | ≥ 1, ≤ 100000 | Whole units, one or more |
| `usedOn` | string |   | max length 200 |   |
| `requestId` | string | yes | min length 8, max length 64 | A key made once for this use where it was pressed: sent again, nothing changes |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `useId` | string | yes |   |   |
| `quantity` | number | yes |   | How many came off the place: the first call's, if this one asked for another |
| `onHand` | number | yes |   | What the place has of the part now |
| `putBackUntil` | string | yes |   | Until when putBackMine takes it back (ISO) |

### putBackMine

Puts back a part you took off your place by mistake, within 10 minutes of using it: the host adds it to the place again, by a ledger row of its own. Once for a use; sent again, nothing changes. Refused for a use that is not yours, and once you no longer hold the place. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `useId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `putBackId` | string | yes |   |   |
| `onHand` | number | yes |   | What the place has of the part now |

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`stock.levels`](/reference/operations/stock/#stocklevels)
- [`stock.movements`](/reference/operations/stock/#stockmovements)

Host modules it asks for: `ops`.
