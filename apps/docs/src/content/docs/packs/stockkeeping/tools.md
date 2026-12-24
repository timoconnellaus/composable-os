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

Every part in use with how many each stock place holds and the total, by name: the business's stock at a glance. With each part, the minimum each place should hold of it and what transfers not ended are moving to and from each place. With search, the parts whose name contains it. The numbers held are the host's, from the stock ledger. Read-only.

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
| `places[].kind` | string or null | yes |   | warehouse, vehicle or other |
| `places[].holders` | array of string | yes |   | The staff accounts that hold the place |
| `parts` | array of object | yes |   |   |
| `parts[].partId` | string | yes |   |   |
| `parts[].name` | string or null | yes |   |   |
| `parts[].code` | string or null | yes |   |   |
| `parts[].unit` | string or null | yes |   |   |
| `parts[].total` | number | yes |   | In all places |
| `parts[].at` | array of object | yes |   | Each place that holds any, in the order of places |
| `parts[].at[].placeId` | string | yes |   |   |
| `parts[].at[].onHand` | number | yes |   |   |
| `parts[].minimums` | array of object | yes |   | Each place with a minimum for it: the fewest the place should hold |
| `parts[].minimums[].placeId` | string | yes |   |   |
| `parts[].minimums[].minimum` | number | yes |   |   |
| `parts[].moving` | array of object | yes |   | Each place a transfer not ended moves it to or from |
| `parts[].moving[].placeId` | string | yes |   |   |
| `parts[].moving[].in` | number | yes |   | Asked for or sent to the place and not received yet |
| `parts[].moving[].out` | number | yes |   | Asked to leave the place and not sent yet |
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

### setMinimum

Sets the fewest of one part one stock place should hold. A place holding fewer shows in the stock list as below minimum: one to move stock into, or to order more of. A minimum never holds up a transfer. 0 clears it. Moves no stock.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |
| `partId` | string | yes | min length 1, max length 64 |   |
| `minimum` | integer | yes | ≥ 0, ≤ 1000000 | Whole units; 0: no minimum |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes |   |   |
| `partId` | string | yes |   |   |
| `minimum` | number | yes |   |   |

### transfers

The transfers of parts between stock places: those not ended (asked for and not sent, or sent and not received), newest first, each with its parts and what both places hold now; and the last ones that ended (received, or put back after being sent). Who is to send and receive each are the staff accounts that hold its places. Read-only.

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
| `open` | array of object | yes |   |   |
| `open[].id` | string | yes |   |   |
| `open[].from` | object | yes |   |   |
| `open[].from.id` | string | yes |   |   |
| `open[].from.name` | string or null | yes |   |   |
| `open[].to` | object | yes |   |   |
| `open[].to.id` | string | yes |   |   |
| `open[].to.name` | string or null | yes |   |   |
| `open[].state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `open[].parts` | number | yes |   |   |
| `open[].items` | number | yes |   |   |
| `open[].short` | number | yes |   | Items sent that did not arrive |
| `open[].belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `open[].restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `open[].askedByName` | string or null | yes |   |   |
| `open[].askedAt` | string or null | yes |   |   |
| `open[].sentByName` | string or null | yes |   |   |
| `open[].sentAt` | string or null | yes |   |   |
| `open[].endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `open[].endedAt` | string or null | yes |   |   |
| `open[].sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `open[].receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `open[].lines` | array of object | yes |   |   |
| `open[].lines[].partId` | string | yes |   |   |
| `open[].lines[].name` | string or null | yes |   |   |
| `open[].lines[].unit` | string or null | yes |   |   |
| `open[].lines[].quantity` | number | yes |   | How many were asked for |
| `open[].lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `open[].lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `open[].lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |
| `ended` | array of object | yes |   |   |
| `ended[].id` | string | yes |   |   |
| `ended[].from` | object | yes |   |   |
| `ended[].from.id` | string | yes |   |   |
| `ended[].from.name` | string or null | yes |   |   |
| `ended[].to` | object | yes |   |   |
| `ended[].to.id` | string | yes |   |   |
| `ended[].to.name` | string or null | yes |   |   |
| `ended[].state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `ended[].parts` | number | yes |   |   |
| `ended[].items` | number | yes |   |   |
| `ended[].short` | number | yes |   | Items sent that did not arrive |
| `ended[].belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `ended[].restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `ended[].askedByName` | string or null | yes |   |   |
| `ended[].askedAt` | string or null | yes |   |   |
| `ended[].sentByName` | string or null | yes |   |   |
| `ended[].sentAt` | string or null | yes |   |   |
| `ended[].endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `ended[].endedAt` | string or null | yes |   |   |
| `ended[].sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `ended[].receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `ended[].lines` | array of object | yes |   |   |
| `ended[].lines[].partId` | string | yes |   |   |
| `ended[].lines[].name` | string or null | yes |   |   |
| `ended[].lines[].unit` | string or null | yes |   |   |
| `ended[].lines[].quantity` | number | yes |   | How many were asked for |
| `ended[].lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `ended[].lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `ended[].lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |
| `truncated` | boolean | yes |   | There are more open transfers than one call answers |

### askTransfer

Asks for parts to be moved from one stock place to another. Moves no stock: the parts come off the place they leave when the transfer is sent (sendTransfer) and are added where they go when it is received (receiveTransfer). Refused for more of a part than the place has to give, counting what is already asked to leave it (`not_enough`). A minimum never holds it up. Safe to send twice (requestId): the transfer already made is answered. cancelTransfer takes it back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `fromId` | string | yes | min length 1, max length 64 | The place the parts leave |
| `toId` | string | yes | min length 1, max length 64 | The place they go to |
| `lines` | array of object | yes | at least 1, at most 50 | Each part once |
| `lines[].partId` | string | yes | min length 1, max length 64 |   |
| `lines[].quantity` | integer | yes | ≥ 1, ≤ 100000 | Whole units, one or more |
| `requestId` | string | yes | min length 8, max length 64 | A key made once where it was pressed: sent again, nothing changes |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### sendTransfer

Marks a transfer sent: its parts come off the place they leave, one ledger row for each, and they are on their way until the transfer is received. A minimum never holds it up: a send that leaves the place below one goes, and the place shows as below minimum. A place with fewer of a part than were asked for sends what it has, and the rest stays asked for as a transfer of its own (restOf); a place with none of any part is refused (`not_enough`). Sent again, nothing changes. A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### receiveTransfer

Receives a sent transfer: what arrived is added to the place it was going to, one ledger row for each part. Without arrived, everything sent arrived; with it, name the parts that came short and how many of each did arrive (0 for none), and the rest stay as sent. What did not arrive is in neither place: correct the stock where it turns up. Refused for a transfer not sent yet, and for one cancelled and put back. Received again, nothing changes. A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |
| `arrived` | array of object |   | at most 50 | Only the parts that came short, with how many of each arrived |
| `arrived[].partId` | string | yes | min length 1, max length 64 |   |
| `arrived[].quantity` | integer | yes | ≥ 0, ≤ 100000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### cancelTransfer

Takes a transfer back. One asked for and not sent is cancelled: nothing had moved. One already sent is refused (`already_sent`) unless putBack is true, which adds every part back to the place it came from, one ledger row for each: only when the parts really are back there. One already received is refused (`already_received`): return the parts with a transfer the other way. Cancelled again, nothing changes. A person's act: an assistant's call waits for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:count` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |
| `putBack` | boolean |   |   | For a transfer already sent: put its parts back where they came from |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### myTransfers

The transfers not ended that leave or come to a stock place you hold (your van): those asked for and not sent, and those sent and not received, newest first, each with its parts and what your own place holds of them. You send the ones that leave your place (sendMine) and receive the ones that come to it (receiveMine); askMine asks the warehouse for parts. A person's own read.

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
| `placeIds` | array of string | yes |   | The places you hold |
| `open` | array of object | yes |   |   |
| `open[].id` | string | yes |   |   |
| `open[].from` | object | yes |   |   |
| `open[].from.id` | string | yes |   |   |
| `open[].from.name` | string or null | yes |   |   |
| `open[].to` | object | yes |   |   |
| `open[].to.id` | string | yes |   |   |
| `open[].to.name` | string or null | yes |   |   |
| `open[].state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `open[].parts` | number | yes |   |   |
| `open[].items` | number | yes |   |   |
| `open[].short` | number | yes |   | Items sent that did not arrive |
| `open[].belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `open[].restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `open[].askedByName` | string or null | yes |   |   |
| `open[].askedAt` | string or null | yes |   |   |
| `open[].sentByName` | string or null | yes |   |   |
| `open[].sentAt` | string or null | yes |   |   |
| `open[].endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `open[].endedAt` | string or null | yes |   |   |
| `open[].sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `open[].receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `open[].lines` | array of object | yes |   |   |
| `open[].lines[].partId` | string | yes |   |   |
| `open[].lines[].name` | string or null | yes |   |   |
| `open[].lines[].unit` | string or null | yes |   |   |
| `open[].lines[].quantity` | number | yes |   | How many were asked for |
| `open[].lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `open[].lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `open[].lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |
| `askedByMe` | array of string | yes |   | Those of them you asked a warehouse for yourself: cancelAskMine takes one not sent back |

### sendMine

Sends a transfer that leaves a stock place you hold (your van): its parts come off the place they leave, one ledger row for each, and they are on their way until the transfer is received. A minimum never holds it up: a send that leaves the place below one goes, and the place shows as below minimum. A place with fewer of a part than were asked for sends what it has, and the rest stays asked for as a transfer of its own (restOf); a place with none of any part is refused (`not_enough`). Sent again, nothing changes. Refused for a place you do not hold. undoSendMine takes it back for 10 minutes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transfer` | object | yes |   |   |
| `transfer.id` | string | yes |   |   |
| `transfer.from` | object | yes |   |   |
| `transfer.from.id` | string | yes |   |   |
| `transfer.from.name` | string or null | yes |   |   |
| `transfer.to` | object | yes |   |   |
| `transfer.to.id` | string | yes |   |   |
| `transfer.to.name` | string or null | yes |   |   |
| `transfer.state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `transfer.parts` | number | yes |   |   |
| `transfer.items` | number | yes |   |   |
| `transfer.short` | number | yes |   | Items sent that did not arrive |
| `transfer.belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `transfer.restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `transfer.askedByName` | string or null | yes |   |   |
| `transfer.askedAt` | string or null | yes |   |   |
| `transfer.sentByName` | string or null | yes |   |   |
| `transfer.sentAt` | string or null | yes |   |   |
| `transfer.endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `transfer.endedAt` | string or null | yes |   |   |
| `transfer.sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `transfer.receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `transfer.lines` | array of object | yes |   |   |
| `transfer.lines[].partId` | string | yes |   |   |
| `transfer.lines[].name` | string or null | yes |   |   |
| `transfer.lines[].unit` | string or null | yes |   |   |
| `transfer.lines[].quantity` | number | yes |   | How many were asked for |
| `transfer.lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `transfer.lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `transfer.lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |
| `undoUntil` | string | yes |   | Until when undoSendMine takes it back (ISO) |

### undoSendMine

Undoes a send you made, within 10 minutes of it and before it is received: every part is put back in the place it left, by a ledger row of its own, and the transfer is asked for again as a new one, which is answered. Refused for a transfer someone else sent, one already received (`already_received`), and once you no longer hold the place. Undone again, nothing changes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### receiveMine

Receives a sent transfer that comes to a stock place you hold (your van): what arrived is added to the place it was going to, one ledger row for each part. Without arrived, everything sent arrived; with it, name the parts that came short and how many of each did arrive (0 for none), and the rest stay as sent. What did not arrive is in neither place: correct the stock where it turns up. Refused for a transfer not sent yet, and for one cancelled and put back. Received again, nothing changes. Refused for a place you do not hold. undoReceiveMine takes it back for 10 minutes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |
| `arrived` | array of object |   | at most 50 | Only the parts that came short, with how many of each arrived |
| `arrived[].partId` | string | yes | min length 1, max length 64 |   |
| `arrived[].quantity` | integer | yes | ≥ 0, ≤ 100000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transfer` | object | yes |   |   |
| `transfer.id` | string | yes |   |   |
| `transfer.from` | object | yes |   |   |
| `transfer.from.id` | string | yes |   |   |
| `transfer.from.name` | string or null | yes |   |   |
| `transfer.to` | object | yes |   |   |
| `transfer.to.id` | string | yes |   |   |
| `transfer.to.name` | string or null | yes |   |   |
| `transfer.state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `transfer.parts` | number | yes |   |   |
| `transfer.items` | number | yes |   |   |
| `transfer.short` | number | yes |   | Items sent that did not arrive |
| `transfer.belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `transfer.restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `transfer.askedByName` | string or null | yes |   |   |
| `transfer.askedAt` | string or null | yes |   |   |
| `transfer.sentByName` | string or null | yes |   |   |
| `transfer.sentAt` | string or null | yes |   |   |
| `transfer.endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `transfer.endedAt` | string or null | yes |   |   |
| `transfer.sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `transfer.receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `transfer.lines` | array of object | yes |   |   |
| `transfer.lines[].partId` | string | yes |   |   |
| `transfer.lines[].name` | string or null | yes |   |   |
| `transfer.lines[].unit` | string or null | yes |   |   |
| `transfer.lines[].quantity` | number | yes |   | How many were asked for |
| `transfer.lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `transfer.lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `transfer.lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |
| `undoUntil` | string | yes |   | Until when undoReceiveMine takes it back (ISO) |

### undoReceiveMine

Undoes a receipt you made, within 10 minutes of it: what arrived comes off your place again, by a ledger row for each part, and the transfer is sent and not received, as it was, to be received again. Refused for a receipt someone else made, when a part has been used since so the place cannot give it back (`used_since`), and once you no longer hold the place. Undone again, nothing changes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### cancelMine

Cancels a transfer already sent from a stock place you hold, before it is received: every part is added back to that place, one ledger row for each. Only when the parts really are back there. Refused for a place you do not hold, for a transfer not sent yet (`not_sent`: the office cancels those), and for one already received (`already_received`). Cancelled again, nothing changes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### partsToAsk

The parts a stock place you hold (your van) can ask the warehouse for: each part by name, with how many your place holds, how many the warehouse holds, and how many are already asked for from the warehouse to your place and not sent. With search, the parts whose name contains it; without, the first 200 by name. `from` is null when there is no warehouse to ask. Refused for a place you do not hold. A person's own read.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |
| Staff | every staff account (`anyStaff`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 | The place you hold that the parts are for |
| `fromId` | string |   | min length 1, max length 64 | The warehouse to ask; left out, the first in use by name |
| `search` | string |   | min length 2, max length 80 | Part of a part's name |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | object or null | yes |   | The warehouse that is asked |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `parts` | array of object | yes |   |   |
| `parts[].id` | string | yes |   |   |
| `parts[].name` | string or null | yes |   |   |
| `parts[].unit` | string or null | yes |   |   |
| `parts[].onHand` | number | yes |   | What your place holds |
| `parts[].atFrom` | number | yes |   | What the warehouse holds |
| `parts[].asked` | number | yes |   | Asked for from the warehouse to your place, not sent yet |

### askMine

Asks the warehouse for parts for a stock place you hold (your van). Moves no stock: the warehouse sends them and you receive them (receiveMine). It is never refused for what the warehouse holds: with fewer than asked it sends what it has and the rest stays to send, and the part shows for the office as one to order. Refused for a place you do not hold and for a place that is not a warehouse (`not_a_warehouse`). Safe to send twice (requestId). cancelAskMine takes it back until it is sent. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `toId` | string | yes | min length 1, max length 64 | The place you hold that the parts are for |
| `fromId` | string |   | min length 1, max length 64 | The warehouse to ask; left out, the one partsToAsk names |
| `lines` | array of object | yes | at least 1, at most 50 | Each part once |
| `lines[].partId` | string | yes | min length 1, max length 64 |   |
| `lines[].quantity` | integer | yes | ≥ 1, ≤ 100000 | Whole units, one or more |
| `requestId` | string | yes | min length 8, max length 64 | A key made once where it was pressed: sent again, nothing changes |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

### cancelAskMine

Cancels a transfer you asked for yourself, before it is sent: nothing had moved. Refused for a transfer someone else asked for, and for one already sent (`already_sent`). Cancelled again, nothing changes. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `stockkeeping:use` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `transferId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.id` | string | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `to` | object | yes |   |   |
| `to.id` | string | yes |   |   |
| `to.name` | string or null | yes |   |   |
| `state` | `"asked"`, `"sent"`, `"received"`, `"returned"`, `"cancelled"` | yes |   | asked: nothing has moved. sent: off the place it left, on its way. received: added where it went. returned: cancelled after it was sent, and put back where it came from. cancelled: cancelled before it was sent |
| `parts` | number | yes |   |   |
| `items` | number | yes |   |   |
| `short` | number | yes |   | Items sent that did not arrive |
| `belowMinimum` | boolean | yes |   | Sending it left the place it came from below a part's minimum: one to order |
| `restOf` | string or null | yes |   | The transfer this is the rest of: that one was sent with fewer than asked for |
| `askedByName` | string or null | yes |   |   |
| `askedAt` | string or null | yes |   |   |
| `sentByName` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `endedByName` | string or null | yes |   | Who received it, put it back or cancelled it |
| `endedAt` | string or null | yes |   |   |
| `sendBy` | array of string | yes |   | The staff accounts that hold the place it leaves |
| `receiveBy` | array of string | yes |   | The staff accounts that hold the place it goes to |
| `lines` | array of object | yes |   |   |
| `lines[].partId` | string | yes |   |   |
| `lines[].name` | string or null | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].quantity` | number | yes |   | How many were asked for |
| `lines[].arrived` | number or null | yes |   | How many arrived, once it has ended |
| `lines[].atFrom` | number or null | yes |   | What the place it leaves holds now; open ones only |
| `lines[].atTo` | number or null | yes |   | What the place it goes to holds now; open ones only |

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`stock.levels`](/reference/operations/stock/#stocklevels)
- [`stock.movements`](/reference/operations/stock/#stockmovements)

Host modules it asks for: `ops`.
