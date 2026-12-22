---
title: "Invoicing: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.invoicing.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### invoices

The invoices of one tab of the Invoices screen, a page at a time: toSend (drafts, newest first), unpaid (issued, sent or part paid, the oldest due date first) or paid (the latest first). Each has its number (none on a draft), state, kind, whom it bills, its total in the currency's minor unit, and its issue and due dates. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `tab` | `"toSend"`, `"unpaid"`, `"paid"` | yes |   |   |
| `cursor` | string |   | max length 1000 | nextCursor of the page before |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].number` | string or null | yes |   | Null on a draft: it is numbered when issued |
| `items[].state` | `"draft"`, `"issued"`, `"sent"`, `"part_paid"`, `"paid"`, `"credited"`, `"void"` | yes |   |   |
| `items[].kind` | `"standard"`, `"deposit"`, `"final"` | yes |   |   |
| `items[].billTo` | string | yes |   | The organisation billed, else the person; empty if neither reads |
| `items[].currency` | string | yes |   |   |
| `items[].total` | number | yes |   | In the currency's minor unit |
| `items[].issuedOn` | string or null | yes |   |   |
| `items[].dueOn` | string or null | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### invoice

One invoice as its sheet prints it: the business's name and details, whom it bills (as printed once issued, else the person's or organisation's name), its lines, the tax by rate, its total, and once issued what is paid and what is owed. With the version to pass back when issuing it, sending it or recording a payment. Amounts are in the currency's minor unit. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `version` | number | yes |   | Pass it back with a write |
| `state` | `"draft"`, `"issued"`, `"sent"`, `"part_paid"`, `"paid"`, `"credited"`, `"void"` | yes |   |   |
| `kind` | `"standard"`, `"deposit"`, `"final"` | yes |   |   |
| `number` | string or null | yes |   |   |
| `currency` | string | yes |   |   |
| `from` | object | yes |   |   |
| `from.name` | string or null | yes |   |   |
| `from.lines` | array of string | yes |   | Its tax number, then its address |
| `billTo` | object | yes |   |   |
| `billTo.name` | string | yes |   |   |
| `billTo.address` | string or null | yes |   |   |
| `billTo.taxNumber` | string or null | yes |   |   |
| `billTo.email` | string or null | yes |   | Where it is emailed, once issued |
| `siteAddress` | string or null | yes |   |   |
| `title` | string or null | yes |   |   |
| `notes` | string or null | yes |   |   |
| `lines` | array of object | yes |   |   |
| `lines[].id` | string | yes |   |   |
| `lines[].description` | string | yes |   |   |
| `lines[].quantity` | number | yes |   |   |
| `lines[].unit` | string or null | yes |   |   |
| `lines[].unitPrice` | number | yes |   |   |
| `lines[].amount` | number | yes |   | As the document's amounts are typed: with or without tax |
| `lines[].deduction` | boolean | yes |   | A deposit already paid, taken off a final invoice |
| `amountsIncludeTax` | boolean | yes |   |   |
| `netTotal` | number | yes |   |   |
| `tax` | array of object | yes |   |   |
| `tax[].label` | string | yes |   |   |
| `tax[].amount` | number | yes |   |   |
| `total` | number | yes |   |   |
| `issuedOn` | string or null | yes |   |   |
| `dueOn` | string or null | yes |   |   |
| `createdAt` | string | yes |   |   |
| `allowPartPayments` | boolean | yes |   |   |
| `money` | object or null | yes |   | Once issued: what is paid, credited and still owed |
| `money.paid` | number | yes |   |   |
| `money.credited` | number | yes |   |   |
| `money.balance` | number | yes |   |   |
| `bank` | array of object | yes |   |   |
| `bank[].label` | string | yes |   |   |
| `bank[].value` | string | yes |   |   |

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`invoice.list`](/reference/operations/invoice/#invoicelist)
- [`invoice.get`](/reference/operations/invoice/#invoiceget)
- [`invoice.settings.get`](/reference/operations/invoice/#invoicesettingsget)
- [`person.list`](/reference/operations/person/#personlist)
- [`organisation.list`](/reference/operations/organisation/#organisationlist)

Host modules it asks for: `ops`.
