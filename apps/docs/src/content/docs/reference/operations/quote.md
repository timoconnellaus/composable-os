---
title: "quote.* operations"
description: "The core operations named quote.*"
sidebar:
  label: "quote"
editUrl: false
---

## quote.accept

Accept a quote from its link, as its customer: give the quote's id and the link's token, the version of the business's quote terms you read, the name you type, and a signature when the terms are agreed to by drawing. Recorded for good as the customer's acceptance of the terms, with the quote as it was shown; a copy is emailed. A quote that asks for a deposit has its deposit invoice issued at once and emailed with its PDF. A quote past its valid-until cannot be accepted.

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
| `quoteId` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `token` | string | yes | min length 1, max length 128 | The token from the quote's link, as the customer's email gave it |
| `versionId` | string | yes | min length 1, max length 64 | The quote terms' version you read (agv_…) |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `signature.width` | `1000` | yes |   |   |
| `signature.height` | `400` | yes |   |   |
| `signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `quoteId` | string | yes |   |   |
| `number` | string or null | yes |   |   |
| `state` | `"accepted"`, `"declined"` | yes |   |   |
| `acceptanceId` | string | yes |   |   |
| `depositInvoice` | object or null | yes |   | The deposit invoice issued with the acceptance, when the quote asks for one |
| `depositInvoice.id` | string | yes |   |   |
| `depositInvoice.number` | string or null | yes |   |   |
| `depositInvoice.total` | number | yes |   |   |

## quote.addLine

Add a line to a draft quote: a record for sale (item: its object and id), priced by the host from the record, or a typed line (description, quantity, unit, unitPrice in minor units, as the quote's amounts are typed). Each line has a tax rate (a key from the invoice settings; left out, the default; null, no tax) and an optional discount (an amount or a percentage, with why), taken off before the tax. The host works out the line's tax, rounded half up, and the quote's totals by rate. At most 50 lines.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read: a draft changed since by someone else is refused |
| `line` | object | yes |   |   |
| `line.item` | object |   |   | A record for sale: the host reads its price. Left out: a typed line |
| `line.item.object` | string | yes | min length 1, max length 80 | A sellable object: a pass type, a ticket type |
| `line.item.id` | string | yes | min length 1, max length 64 |   |
| `line.billable` | object |   |   | Invoices only (invoice.addLine): a billable record, such as a job's line. The host writes the line from it (its description, quantity, unit, price before tax and tax code) and holds it on this invoice; give nothing else but a discount |
| `line.billable.object` | string | yes | min length 1, max length 80 | An object whose records are billable lines: jobs.line |
| `line.billable.id` | string | yes | min length 1, max length 64 |   |
| `line.description` | string |   | min length 1, max length 500 | What it is, as printed. A record's line defaults to its title |
| `line.quantity` | number |   | &gt; 0, ≤ 10000, default `1` | How many: up to three decimals, for hours and metres |
| `line.unit` | string or null |   |   | hours, m, each |
| `line.unitPrice` | integer |   | ≥ 0, ≤ 100000000 | A typed line's price for one, in minor units, as amounts are typed on this document (with or without tax) |
| `line.taxRate` | string or null |   |   | A tax rate's key from the invoice settings; null for no tax; left out: the default |
| `line.discount` | object or null |   |   | Money off this line, before its tax |
| `line.discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `line.discount.value` | integer | yes | ≥ 1, ≤ 10000000000 | An amount in minor units, or hundredths of a percent (1000 = 10%) |
| `line.discount.reason` | string | yes | min length 1, max length 200 | Why: printed for staff, kept in the audit |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.create

Start a quote as a draft: whom it is for (a Person, or an Organisation with its contact Person), an optional site address, the record it is about, a title, notes for the customer, valid-until, a deposit, and lines. A line is a record for sale (a pass type, a ticket type, a price-list item), priced by the host, or a typed line with a description, quantity, unit and unit price; each has a tax rate from the invoice settings and an optional discount. The host works out each line's tax and the totals. A draft has no number and changes freely: nothing is sent until a person sends it. Amounts are integers in the currency's minor unit.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `billTo` | object or null |   |   |   |
| `billTo.personId` | string | yes | min length 1, max length 64 | The Person billed, or the organisation's contact Person |
| `billTo.organisationId` | string or null |   |   | The Organisation billed, with personId as its contact |
| `siteAddress` | string or null |   |   | Where the work is, when not the bill-to's address |
| `about` | object or null |   |   |   |
| `about.object` | string | yes | min length 1, max length 80 |   |
| `about.id` | string | yes | min length 1, max length 64 |   |
| `title` | string or null |   |   |   |
| `notes` | string or null |   |   | For the customer, printed on the document |
| `taxMode` | `"exclusive"`, `"inclusive"` |   |   | Whether unit prices are typed without tax (added on top) or with it (inside) |
| `validUntil` | string or null |   |   | Left empty: the settings' validity from the day it is sent |
| `deposit` | object |   |   | What the customer pays when they accept: none, an amount, or a percentage |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | integer or null |   | default `null` | An amount in minor units, or hundredths of a percent (2500 = 25%) |
| `lines` | array of object |   | at most 50 | Lines to start with (each as quote.addLine / invoice.addLine takes one) |
| `lines[].item` | object |   |   | A record for sale: the host reads its price. Left out: a typed line |
| `lines[].item.object` | string | yes | min length 1, max length 80 | A sellable object: a pass type, a ticket type |
| `lines[].item.id` | string | yes | min length 1, max length 64 |   |
| `lines[].billable` | object |   |   | Invoices only (invoice.addLine): a billable record, such as a job's line. The host writes the line from it (its description, quantity, unit, price before tax and tax code) and holds it on this invoice; give nothing else but a discount |
| `lines[].billable.object` | string | yes | min length 1, max length 80 | An object whose records are billable lines: jobs.line |
| `lines[].billable.id` | string | yes | min length 1, max length 64 |   |
| `lines[].description` | string |   | min length 1, max length 500 | What it is, as printed. A record's line defaults to its title |
| `lines[].quantity` | number |   | &gt; 0, ≤ 10000, default `1` | How many: up to three decimals, for hours and metres |
| `lines[].unit` | string or null |   |   | hours, m, each |
| `lines[].unitPrice` | integer |   | ≥ 0, ≤ 100000000 | A typed line's price for one, in minor units, as amounts are typed on this document (with or without tax) |
| `lines[].taxRate` | string or null |   |   | A tax rate's key from the invoice settings; null for no tax; left out: the default |
| `lines[].discount` | object or null |   |   | Money off this line, before its tax |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | integer | yes | ≥ 1, ≤ 10000000000 | An amount in minor units, or hundredths of a percent (1000 = 10%) |
| `lines[].discount.reason` | string | yes | min length 1, max length 200 | Why: printed for staff, kept in the audit |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.decline

Decline a quote from its link, as its customer, with your reason if you want to give one. The business is told. A quote past its valid-until has already lapsed.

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
| `quoteId` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `token` | string | yes | min length 1, max length 128 | The token from the quote's link, as the customer's email gave it |
| `reason` | string |   | min length 1, max length 1000 | Why, for the business |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `quoteId` | string | yes |   |   |
| `number` | string or null | yes |   |   |
| `state` | `"accepted"`, `"declined"` | yes |   |   |

## quote.delete

Delete a draft quote and its lines, for good. Only a draft: a quote that has a number is withdrawn instead.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read: a draft changed since by someone else is refused |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `deleted` | `true` | yes |   |   |

## quote.expireDue

Platform use only: the sent quotes whose valid-until has passed become expired (the minute cron). No input names a quote.

|  |  |
| --- | --- |
| Permission | `invoices:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `expired` | array of string | yes |   |   |

## quote.get

One quote with its lines, totals by rate, whom it bills and (once sent) its number and the bill-to as printed. Amounts are integers in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.list

A page of quotes, newest first unless sorted otherwise, without their lines (quote.get has them). Filter and sort on state, number, personId, organisationId, total, createdAt, validUntil. Pass nextCursor back as cursor for the next page. Read-only.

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
| `items[].number` | string or null | yes |   |   |
| `items[].state` | string | yes |   |   |
| `items[].currency` | string | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].organisationId` | string or null | yes |   |   |
| `items[].netTotal` | number | yes |   |   |
| `items[].taxTotal` | number | yes |   |   |
| `items[].total` | number | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `items[].updatedAt` | string | yes |   |   |
| `items[].validUntil` | string or null |   |   |   |
| `items[].kind` | `"standard"`, `"deposit"`, `"final"` |   |   |   |
| `items[].issuedOn` | string or null |   |   |   |
| `items[].dueOn` | string or null |   |   |   |
| `nextCursor` | string or null | yes |   |   |

## quote.removeLine

Remove a line from a draft quote. The others close up, and the totals are worked out again.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 | The line's id |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read: a draft changed since by someone else is refused |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.reviseAs

Revise a sent quote: copy it into a new draft that replaces it ("replaces Q-0041"), to change and send. The sent quote stands until the new one is sent, which withdraws it in the same step; if the customer accepted it meanwhile, the new one cannot be sent. Returns the new draft.

|  |  |
| --- | --- |
| Permission | `invoices:send` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.send

Send a draft quote: it takes the next number of the quote series (Q-0041), its bill-to as printed, its valid-until (the draft's, or today plus the settings' validity) and the token its link carries, which only the customer's email will show. From then on it is never changed: it is withdrawn, or revised as a new quote. A draft that revises a sent quote withdraws that one in the same step, and is refused if it was accepted meanwhile. Refused without lines, without whom it is for, past its valid-until, and while the business has no quote terms published (Settings, Agreements: the customer accepts them with the quote). Once it is sent, the host emails it to the bill-to's email with its PDF attached and the link; `email` in the answer says whether that email went, waits for a person, or did not go and why. An AI assistant can ask; a person approves. Returns the quote.

|  |  |
| --- | --- |
| Permission | `invoices:send` |
| Risk | `outbound` |
| Audiences | `staff` |
| Actors | `human`, `assistant`, `mcp` |
| Also | always reviewed when called by `assistant`, `mcp` (`alwaysReview`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `version` | integer | yes | ≥ 0, ≤ 9007199254740991 | The version you read (from quote.get): required, so what is approved is what was asked; one changed since is refused |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |
| `email` | object |   |   |   |
| `email.status` | `"sent"`, `"waiting"`, `"not_sent"` | yes |   | sent: handed to the email provider. waiting: held for a person's approval. not_sent: it did not go; reason says why |
| `email.reason` | string or null | yes |   | Why it was not sent, in plain words; null otherwise |

## quote.update

Change a draft quote: whom it is for, the site address, what it is about, title, notes, valid-until, the deposit, or whether its amounts are typed with or without tax (its lines are priced again). Only what is given changes; null clears. A sent quote is never changed: it is withdrawn and a new one sent.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read: a draft changed since by someone else is refused |
| `billTo` | object or null |   |   |   |
| `billTo.personId` | string | yes | min length 1, max length 64 | The Person billed, or the organisation's contact Person |
| `billTo.organisationId` | string or null |   |   | The Organisation billed, with personId as its contact |
| `siteAddress` | string or null |   |   | Where the work is, when not the bill-to's address |
| `about` | object or null |   |   |   |
| `about.object` | string | yes | min length 1, max length 80 |   |
| `about.id` | string | yes | min length 1, max length 64 |   |
| `title` | string or null |   |   |   |
| `notes` | string or null |   |   | For the customer, printed on the document |
| `taxMode` | `"exclusive"`, `"inclusive"` |   |   | Whether unit prices are typed without tax (added on top) or with it (inside) |
| `validUntil` | string or null |   |   | Left empty: the settings' validity from the day it is sent |
| `deposit` | object |   |   | What the customer pays when they accept: none, an amount, or a percentage |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | integer or null |   | default `null` | An amount in minor units, or hundredths of a percent (2500 = 25%) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.updateLine

Change a line of a draft quote: its description, quantity, unit, unit price (a typed line's only: a record's line keeps the host's price), tax rate, discount (null removes it) or position (the others move along). Only what is given changes. The host works out the line's tax and the quote's totals again.

|  |  |
| --- | --- |
| Permission | `invoices:write` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 | The line's id |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read: a draft changed since by someone else is refused |
| `change` | object | yes |   |   |
| `change.description` | string |   | min length 1, max length 500 |   |
| `change.quantity` | number |   | &gt; 0, ≤ 10000 | How many: up to three decimals, for hours and metres |
| `change.unit` | string or null |   |   |   |
| `change.unitPrice` | integer |   | ≥ 0, ≤ 100000000 |   |
| `change.taxRate` | string or null |   |   | A tax rate's key from the invoice settings; null for no tax; left out: the default |
| `change.discount` | object or null |   |   |   |
| `change.discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `change.discount.value` | integer | yes | ≥ 1, ≤ 10000000000 | An amount in minor units, or hundredths of a percent (1000 = 10%) |
| `change.discount.reason` | string | yes | min length 1, max length 200 | Why: printed for staff, kept in the audit |
| `change.position` | integer |   | ≥ 0, ≤ 50 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |

## quote.view

See one quote from its link, as its customer: give the quote's id and the link's token. Returns the quote as it was sent (the work, the prices, the tax, the total and the deposit asked on acceptance), whether it can still be accepted or declined, the business's quote terms to agree to, and once it is accepted its deposit invoice and what that still owes. The link opens that quote only, from when it is sent until 90 days after it is accepted, declined or lapsed, and never once the business withdraws it. A wrong id, a wrong token and an old link are all not found. Read-only.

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
| `quoteId` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `token` | string | yes | min length 1, max length 128 | The token from the link, as the customer's email gave it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `number` | string or null | yes |   |   |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.name` | string or null | yes |   |   |
| `billTo.address` | string or null | yes |   |   |
| `billTo.taxNumber` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | number | yes |   | What a discount took off this line, in minor units; 0 for none |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].deduction` | boolean | yes |   | A line that takes off what was paid before (a deposit) |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `business` | object | yes |   |   |
| `business.name` | string | yes |   | The business's name, as its customers know it |
| `business.details` | object | yes |   |   |
| `business.details.legalName` | string or null | yes |   |   |
| `business.details.addressLines` | array of string | yes | at most 6 |   |
| `business.details.taxNumber` | string or null | yes |   |   |
| `business.details.taxNumberLabel` | string or null | yes |   | What the business's tax number is called on its documents |
| `business.bank` | array of object | yes |   | For a bank transfer, as the business entered them |
| `business.bank[].label` | string | yes | min length 1, max length 60 |   |
| `business.bank[].value` | string | yes | min length 1, max length 120 |   |
| `business.footer` | string or null | yes |   |   |
| `state` | `"sent"`, `"accepted"`, `"declined"`, `"expired"` | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `canDecide` | boolean | yes |   | Sent and not past its valid-until: it can still be accepted or declined |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `deposit.amount` | number | yes |   | What is due on acceptance, in minor units; 0 for none |
| `terms` | array of object | yes |   | The business's quote terms in effect, to agree to when accepting |
| `terms[].id` | string | yes |   |   |
| `terms[].documentId` | string | yes |   |   |
| `terms[].number` | number | yes |   |   |
| `terms[].kind` | string | yes |   |   |
| `terms[].title` | string | yes |   |   |
| `terms[].body` | any | yes |   |   |
| `terms[].tickLabel` | string | yes |   |   |
| `terms[].childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `terms[].questions` | array of object or null | yes |   |   |
| `terms[].questions.key` | string | yes |   |   |
| `terms[].questions.text` | string | yes |   |   |
| `terms[].questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `terms[].questions.noteOnYes` | boolean | yes |   |   |
| `terms[].how` | `"typed"`, `"drawn"` | yes |   |   |
| `terms[].effectiveFrom` | string | yes |   |   |
| `terms[].hash` | string | yes |   |   |
| `acceptedAt` | string or null | yes |   |   |
| `declinedAt` | string or null | yes |   |   |
| `depositInvoice` | object or null | yes |   | Once accepted: the deposit invoice the acceptance issued, when the quote asked |
| `depositInvoice.id` | string | yes |   |   |
| `depositInvoice.number` | string or null | yes |   |   |
| `depositInvoice.state` | `"issued"`, `"sent"`, `"part_paid"`, `"paid"`, `"credited"` | yes |   |   |
| `depositInvoice.total` | number | yes |   |   |
| `depositInvoice.dueOn` | string or null | yes |   |   |
| `depositInvoice.money` | object | yes |   |   |
| `depositInvoice.money.paid` | number | yes |   |   |
| `depositInvoice.money.credited` | number | yes |   |   |
| `depositInvoice.money.balance` | number | yes |   | What is still owed, in minor units |
| `payOnline` | boolean | yes |   | Whether the business takes payments online |

## quote.withdraw

Withdraw a sent quote: the customer can no longer accept or decline it from its link. To offer something different, revise it (quote.reviseAs) and send the new one, which withdraws it for you. Returns the quote.

|  |  |
| --- | --- |
| Permission | `invoices:send` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The quote's id (qt_…) |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read (from quote.get): required, so what is approved is what was asked; one changed since is refused |
| `reason` | string |   | min length 1, max length 500 | Why, for the timeline |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `number` | string or null | yes |   | Given when sent or issued; null on a draft |
| `currency` | string | yes |   |   |
| `taxMode` | `"exclusive"`, `"inclusive"` | yes |   |   |
| `billTo` | object | yes |   |   |
| `billTo.personId` | string or null | yes |   |   |
| `billTo.organisationId` | string or null | yes |   |   |
| `billTo.printed` | object or null | yes |   | As printed, fixed when sent or issued |
| `billTo.printed.name` | string or null | yes |   |   |
| `billTo.printed.address` | string or null | yes |   |   |
| `billTo.printed.taxNumber` | string or null | yes |   |   |
| `billTo.printed.email` | string or null | yes |   |   |
| `siteAddress` | string or null | yes |   |   |
| `about` | object or null | yes |   |   |
| `about.object` | string | yes |   |   |
| `about.id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].position` | number | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   | For one, in minor units, as the document's amounts are typed |
| `lines[].taxRate` | object or null | yes |   |   |
| `lines[].taxRate.key` | string | yes |   |   |
| `lines[].taxRate.label` | string | yes |   |   |
| `lines[].taxRate.rate` | number | yes |   |   |
| `lines[].discount` | object or null | yes |   |   |
| `lines[].discount.kind` | `"amount"`, `"percent"` | yes |   |   |
| `lines[].discount.value` | number | yes |   |   |
| `lines[].discount.reason` | string | yes |   |   |
| `lines[].discount.amount` | number | yes |   | What it took off, in minor units |
| `lines[].net` | number | yes |   |   |
| `lines[].tax` | number | yes |   |   |
| `lines[].total` | number | yes |   |   |
| `lines[].source` | `"record"`, `"custom"`, `"deduction"` | yes |   |   |
| `lines[].item` | object or null | yes |   |   |
| `lines[].item.object` | string | yes |   |   |
| `lines[].item.id` | string | yes |   |   |
| `netTotal` | number | yes |   |   |
| `taxTotal` | number | yes |   |   |
| `total` | number | yes |   |   |
| `taxByRate` | array of object | yes |   |   |
| `taxByRate[].key` | string | yes |   |   |
| `taxByRate[].label` | string | yes |   |   |
| `taxByRate[].rate` | number | yes |   |   |
| `taxByRate[].net` | number | yes |   |   |
| `taxByRate[].tax` | number | yes |   |   |
| `taxByRate[].total` | number | yes |   |   |
| `version` | number | yes |   | Moves with every write |
| `createdAt` | string | yes |   |   |
| `updatedAt` | string | yes |   |   |
| `validUntil` | string or null | yes |   |   |
| `deposit` | object | yes |   |   |
| `deposit.kind` | `"none"`, `"amount"`, `"percent"` | yes |   |   |
| `deposit.value` | number or null | yes |   |   |
| `replacesQuoteId` | string or null | yes |   |   |
| `sentAt` | string or null | yes |   |   |
| `acceptanceId` | string or null |   |   | Once accepted: the customer's acceptance of the quote terms (an agreement acceptance) |
| `acceptedAt` | string or null |   |   |   |
| `declinedAt` | string or null |   |   |   |
| `declineReason` | string or null |   |   | Why the customer declined, as they put it |
| `withdrawnAt` | string or null |   |   |   |
| `expiredAt` | string or null |   |   |   |
