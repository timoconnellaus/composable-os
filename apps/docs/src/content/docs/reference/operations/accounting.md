---
title: "accounting.* operations"
description: "The core operations named accounting.*"
sidebar:
  label: "accounting"
editUrl: false
---

## accounting.approveDay

Approve one day's entries for the books (a person): while approval is on, each day's entries (its summary, transfers, contacts and documents) wait until a person approves the whole day; then they are sent. Skip an entry first to leave it out. Each day approved for the first time counts towards the days after which entries go on their own; a day nobody approved does not count.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `day` | string | yes |   | The day the entries belong to, YYYY-MM-DD |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `day` | string | yes |   |   |
| `approved` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Entries now queued to send |
| `approvedDays` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `approveUntil` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `automatic` | boolean | yes |   |   |

## accounting.contact.match

Decide which contact in the books a customer is (a person): one of the candidates listed by accounting.contacts.pending, or a new contact. The customer's invoices then go under it. A chosen contact takes the customer's name, email, address and tax number from here. Nothing is merged or deleted in the books.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The match's id |
| `choice` | object | yes |   | Link one of the candidates by its ref, or create a new contact |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"linked"`, `"created"` | yes |   |   |

## accounting.contacts.pending

The customers whose contact in the books a person must choose: each has contacts in the books that may be the same customer (the same email on several, or only a name alike). Their invoices wait until one is chosen or a new contact is asked for. Candidates carry the books' own name, email and tax number.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `read` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `matches` | array of object | yes |   |   |
| `matches[].id` | string | yes |   |   |
| `matches[].object` | `"person"`, `"organisation"` | yes |   |   |
| `matches[].objectId` | string | yes |   |   |
| `matches[].name` | string | yes |   | The customer's name as the invoice bills it |
| `matches[].candidates` | array of object | yes |   |   |
| `matches[].candidates[].ref` | string | yes |   | The contact's ref in the books |
| `matches[].candidates[].name` | string | yes |   |   |
| `matches[].candidates[].email` | string or null | yes |   |   |
| `matches[].candidates[].taxNumber` | string or null | yes |   |   |
| `matches[].candidates[].archived` | boolean | yes |   | Archived in the books: chosen only by a person |
| `matches[].createdAt` | string | yes |   |   |

## accounting.issues

What needs a person before the books are right, as counts: entries held (by reason), entries waiting for a day to be approved, entries whose outcome is unknown, customers waiting to be matched to a contact, and payments the books show that nobody recorded here. Reads only this business's own record; the books are not called.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `held` | array of object | yes |   |   |
| `held[].code` | string or null | yes |   |   |
| `held[].count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `awaitingApproval` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `unknown` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `contactsToMatch` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `paidInBooks` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## accounting.log

What was sent to the books and what waits: one entry per daily summary, payout, customer, invoice, payment, credit note and refund, newest day first, with its state, the books' record once sent, why it waits when it does, and its lines exactly as sent. Filter by state or by day. Reads only this business's own record; the books are not called.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"awaiting_approval"`, `"queued"`, `"sending"`, `"sent"`, `"retrying"`, `"held"`, `"unknown"`, `"skipped"` |   |   |   |
| `from` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | First day (YYYY-MM-DD) |
| `to` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Last day (YYYY-MM-DD) |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |
| `offset` | integer |   | ≥ 0, ≤ 100000, default `0` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entries` | array of object | yes |   |   |
| `entries[].id` | string | yes |   |   |
| `entries[].kind` | string | yes |   | summary, transfer, contact, invoice, credit_note, payment, refund |
| `entries[].reference` | string | yes |   | The reference the entry carries in the books |
| `entries[].day` | string | yes |   | The day it is dated in the books (YYYY-MM-DD) |
| `entries[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | In the currency's minor unit (cents) |
| `entries[].state` | `"awaiting_approval"`, `"queued"`, `"sending"`, `"sent"`, `"retrying"`, `"held"`, `"unknown"`, `"skipped"` | yes |   |   |
| `entries[].problem` | object or null | yes |   | Why it waits, when it does |
| `entries[].problem.code` | string or null | yes |   |   |
| `entries[].problem.text` | string or null | yes |   |   |
| `entries[].booksRef` | string or null | yes |   | The books' own record, once sent |
| `entries[].sentAt` | string or null | yes |   |   |
| `entries[].skipReason` | string or null | yes |   |   |
| `entries[].lines` | array of any | yes |   | Exactly what was sent, or will be |
| `more` | boolean | yes |   |   |

## accounting.map.clear

Forget which books account or tax rate one kind of host money goes to. Entries not yet sent that need it are held until it is mapped again; nothing sent changes. A person only.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"category"`, `"tax"`, `"fees"`, `"clearing"`, `"bank"`, `"method"`, `"rounding"`, `"refunds"`, `"invoice_default"` | yes |   | What is mapped: `category` (a kind of sale, by its category key), `tax` (a tax code, to a tax rate), `fees` (the payment provider's fees), `clearing` (card money on its way to the bank), `bank` (where payouts land), `method` (a recorded-payment kind: transfer, cash, cheque, card machine, other), `rounding`, `refunds`, `invoice_default` (an invoice line with no category) |
| `hostKey` | string or null |   |   | For category, tax and method: the category key, tax code or recorded-payment kind |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cleared` | boolean | yes |   |   |

## accounting.map.set

Choose which of the books' accounts (or, for a tax code, which tax rate) one kind of host money goes to, from the books' own lists: a category of sale, a tax code, the provider's fees, the clearing account, the bank account payouts land in, a recorded-payment kind, rounding, refunds, or an invoice line with no category. `booksName` is the name the books gave it when it was chosen. A change applies only to entries not yet sent; a person only.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"category"`, `"tax"`, `"fees"`, `"clearing"`, `"bank"`, `"method"`, `"rounding"`, `"refunds"`, `"invoice_default"` | yes |   | What is mapped: `category` (a kind of sale, by its category key), `tax` (a tax code, to a tax rate), `fees` (the payment provider's fees), `clearing` (card money on its way to the bank), `bank` (where payouts land), `method` (a recorded-payment kind: transfer, cash, cheque, card machine, other), `rounding`, `refunds`, `invoice_default` (an invoice line with no category) |
| `hostKey` | string or null |   |   | For category, tax and method: the category key, tax code or recorded-payment kind |
| `booksRef` | string | yes | min length 1, max length 200 | The books' own id for the account or rate |
| `booksName` | string | yes | min length 1, max length 200 | Its name in the books, as read |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changed` | boolean | yes |   |   |
| `row` | object | yes |   |   |
| `row.kind` | `"category"`, `"tax"`, `"fees"`, `"clearing"`, `"bank"`, `"method"`, `"rounding"`, `"refunds"`, `"invoice_default"` | yes |   |   |
| `row.hostKey` | string or null | yes |   |   |
| `row.target` | `"account"`, `"tax_rate"` | yes |   |   |
| `row.booksRef` | string | yes |   |   |
| `row.booksName` | string | yes |   |   |
| `row.setBy` | string | yes |   |   |
| `row.setAt` | string | yes |   |   |

## accounting.options

The books' own lists, read live from the connected books: their name, currency and lock date, their accounts and their tax rates, for choosing where each kind of money goes. Nothing is written. Fails when no books are connected or they cannot be reached.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `books` | any | yes |   | Name, base currency and lock date, as the books give them |
| `accounts` | array of any | yes |   |   |
| `taxRates` | array of any | yes |   |   |

## accounting.paidInBooks.list

The payments the books show on invoices sent from here that nobody recorded here: for each, the invoice, the day, the amount and the books' reference. Read twice a day. Nothing is marked paid by this: a person records each on its invoice, or dismisses it. Pass an invoice to see only its own.

|  |  |
| --- | --- |
| Permission | `invoices:payments` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `invoiceId` | string |   | min length 1, max length 64 |   |
| `state` | `"open"`, `"recorded"`, `"dismissed"` |   | default `"open"` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `payments` | array of object | yes |   |   |
| `payments[].id` | string | yes |   |   |
| `payments[].invoiceId` | string | yes |   |   |
| `payments[].paidOn` | string | yes |   | The day the books show (YYYY-MM-DD) |
| `payments[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | In the currency's minor unit (cents) |
| `payments[].booksRef` | string | yes |   | The payment's own reference in the books |
| `payments[].state` | `"open"`, `"recorded"`, `"dismissed"` | yes |   |   |

## accounting.paidInBooks.resolve

Decide a payment the books show that nobody recorded here (a person). Either name the payment you have just recorded on the invoice for it (invoice.recordPayment, the same amount): the two are linked and that payment is not sent to the books a second time. Or dismiss it with why, when the books are wrong. Refused once the payment recorded here has already gone to the books.

|  |  |
| --- | --- |
| Permission | `invoices:payments` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The id from accounting.paidInBooks.list |
| `choice` | object | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"recorded"`, `"dismissed"` | yes |   |   |

## accounting.post.retry

Try a held entry again, or one waiting to retry, now (a person), once what held it is put right (a contact, an account in the books, a refusal). An entry already in the books whose reference was not found is looked up again, never sent again; any other is looked up by its reference before anything is written, so it is never in the books twice. One waiting in Approvals is decided there. An entry before the start date is never sent.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The entry's id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"queued"`, `"unknown"` | yes |   |   |

## accounting.post.skip

Leave one entry out of the books for good (a person), with why: one waiting for approval, queued, held or waiting to retry. Never one being sent, sent, in the books, or whose outcome is not yet known. One waiting in Approvals is turned down there with it. Its money is listed on the log as not in the books; an entry that depends on it is held.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The entry's id |
| `reason` | string | yes | min length 1, max length 500 | Why it is left out |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"skipped"` | yes |   |   |

## accounting.settings.get

The accounting sync's settings: the books chosen (an accounting connection and the books on it), the start date (nothing dated before it is sent), whether it is on, approval (how many days a person has approved and after how many sending is automatic), the settle delay, the mapping (which of the books' accounts and tax rates each kind of sale, tax, fee, payout and recorded payment goes to) and the accounting connections an admin may choose. Read-only.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `books` | object or null | yes |   | The accounting connection and the books on it, or null when none is chosen |
| `books.connectionId` | string | yes |   |   |
| `books.resource` | string | yes |   |   |
| `books.title` | string or null | yes |   |   |
| `books.status` | string or null | yes |   |   |
| `startDate` | string or null | yes |   | Nothing dated before it is ever sent |
| `enabled` | boolean | yes |   |   |
| `approval` | object | yes |   |   |
| `approval.approvedDays` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `approval.approveUntil` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `approval.automatic` | boolean | yes |   | Approval is over: entries go without a person approving |
| `settleDays` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `updatedBy` | string or null | yes |   |   |
| `updatedAt` | string or null | yes |   |   |
| `mapping` | array of object | yes |   |   |
| `mapping[].kind` | `"category"`, `"tax"`, `"fees"`, `"clearing"`, `"bank"`, `"method"`, `"rounding"`, `"refunds"`, `"invoice_default"` | yes |   |   |
| `mapping[].hostKey` | string or null | yes |   |   |
| `mapping[].target` | `"account"`, `"tax_rate"` | yes |   |   |
| `mapping[].booksRef` | string | yes |   |   |
| `mapping[].booksName` | string | yes |   |   |
| `mapping[].setBy` | string | yes |   |   |
| `mapping[].setAt` | string | yes |   |   |
| `choices` | array of object | yes |   |   |
| `choices[].connectionId` | string | yes |   |   |
| `choices[].vendor` | string | yes |   |   |
| `choices[].title` | string | yes |   |   |
| `choices[].status` | string | yes |   |   |
| `choices[].resources` | array of object | yes |   |   |
| `choices[].resources[].key` | string | yes |   |   |
| `choices[].resources[].url` | string or null | yes |   |   |

## accounting.settings.update

Change the accounting sync's settings (a human admin): choose the books (an accounting connection made in Settings → Integrations, and the books bound on it), the start date (nothing dated before it is ever sent; fixed once anything was sent), the number of days a person approves before sending is automatic (14 to 365), putting approval back on (`restartApproval`: the count starts again), the settle delay in days, and turning it on or off. Turning it on needs the books, an active connection and a start date; the books change only while it is off.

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
| `books` | object or null |   |   | The books; null clears them (only while off) |
| `books.connectionId` | string | yes | min length 1, max length 64 |   |
| `books.resource` | string | yes | min length 1, max length 200 | The books' resource key on the connection |
| `startDate` | string |   |   | A date, YYYY-MM-DD |
| `approveUntil` | integer |   | ≥ 14, ≤ 365 |   |
| `restartApproval` | `true` |   |   | Put approval back on: every day waits for a person again until the count is reached |
| `settleDays` | integer |   | ≥ 1, ≤ 14 |   |
| `enabled` | boolean |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `books` | object or null | yes |   | The accounting connection and the books on it, or null when none is chosen |
| `books.connectionId` | string | yes |   |   |
| `books.resource` | string | yes |   |   |
| `books.title` | string or null | yes |   |   |
| `books.status` | string or null | yes |   |   |
| `startDate` | string or null | yes |   | Nothing dated before it is ever sent |
| `enabled` | boolean | yes |   |   |
| `approval` | object | yes |   |   |
| `approval.approvedDays` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `approval.approveUntil` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `approval.automatic` | boolean | yes |   | Approval is over: entries go without a person approving |
| `settleDays` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `updatedBy` | string or null | yes |   |   |
| `updatedAt` | string or null | yes |   |   |

## accounting.void.request

Ask for an invoice or a credit note the host sent to be voided in the books (a person), with why. Nothing is voided by this: the void waits in Approvals for a human admin, whatever the approval settings. Only a document the host posted can be voided, and only while no money is recorded against it in the books. Nothing is deleted, and the invoice here is not changed.

|  |  |
| --- | --- |
| Permission | `accounting:manage` |
| Risk | `outbound` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The entry's id |
| `reason` | string | yes | min length 1, max length 500 | Why it is voided, shown to the approver |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `waiting` | boolean | yes |   | The void waits in Approvals for a person |
