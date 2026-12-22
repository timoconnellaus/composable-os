# Stage 129: The shared quote and invoice model

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Quote, Invoice,
Credit note, Billable, Void, Credited, Bill-to, Issue, Document line, Tax rate, Document event log,
Party, Line and variation), stage specs [35](35-invoices-quotes.md) (Invoices and quotes) and
[39](39-jobs.md) (Jobs, steps 8 and 9), [`docs/domains/trades.md`](../domains/trades.md) (Real
estate work), ADRs [0730](../adr/0730-quotes-invoices-and-credit-notes-as-core-records.md) to
[0736](../adr/0736-accepting-a-quote-is-an-agreement-acceptance.md),
[0757](../adr/0757-billable-lines-taken-once-released-on-void.md),
[1141](../adr/1141-parties-a-core-record-on-any-object.md) and
[1490](../adr/1490-one-quote-and-invoice-model-a-product-configures.md) (proposed with this spec).

Status: **draft, not agreed** (2026-12-22). Design only: this spec changes no code. It was written
from the code and the specs on `main`, with no interview. The five choices under "Choices for the
owner" are open; each has a recommended answer the rest of the spec assumes. Build nothing from it
until the status says "spec agreed".

## The model in one page

This section is the reference for anyone drawing a quote or invoice screen. Everything in it is on
`main` today unless marked **proposed**. Names in `code` are the stored names; the words beside
them are what a person reads.

### The records

| Record | Table, id | What it is |
| --- | --- | --- |
| Quote | `core_quote`, `qt_…` | An offer at stated prices, valid until a date, that the customer accepts or declines |
| Invoice | `core_invoice`, `inv_…` | A numbered request for payment. Every issued invoice has its own order, which holds what is paid and owed |
| Credit note | `core_credit_note`, `cn_…` | A numbered document that reduces what one invoice asks for |
| Document line | `core_quote_line`, `core_invoice_line`, `core_credit_note_line` | One line of a document |
| Document event log | `core_invoice_event` | What happened in money terms, append-only |
| Invoice settings | `invoice.settings.get` | The business's details, bank details, numbering, tax rates, terms and reminders |

A product never has its own quote or invoice record. Jobs has lines (`jobs.line`); a document takes
them as its lines.

### States

| Record | State | Shown as | How it gets there |
| --- | --- | --- | --- |
| Quote | `draft` | Draft | Staff write it; no number yet; changed freely |
| | `sent` | Sent | `quote.send`: gets its number and its link; nothing it says changes again |
| | `accepted` | Accepted | The customer, by the link (or in My account) |
| | `declined` | Declined | The customer, with an optional reason |
| | `expired` | Expired | The host, the day after valid-until |
| | `withdrawn` | Withdrawn | Staff, or by sending the quote that replaces it |
| Invoice | `draft` | Draft | Staff write it; no number yet |
| | `issued` | Issued | `invoice.issue`: gets its number and its order |
| | `sent` | Sent | `invoice.send` (stage 35 step 7, not built) |
| | `part_paid` | Part paid | The host, from its order |
| | `paid` | Paid | The host, from its order |
| | `credited` | Credited | A credit note for the whole of it |
| | `void` | Void | `invoice.void`, on an invoice nothing was paid on |
| Credit note | `draft`, `issued` | Draft, Issued | Staff; issuing needs `invoices:credit` and a person |

**Overdue** is not a state. It is an invoice in `issued`, `sent` or `part_paid` past its due date,
and a screen shows it as a badge beside the state. Nobody sets a money state by hand.

### Main fields

**Quote and invoice share these:**

| Field | Stored as | Notes |
| --- | --- | --- |
| Number | `number` | `Q-0041`, `INV-0042`, `CN-0007`. Empty on a draft. The prefix is a setting |
| Bill-to | `person_id`, or `organisation_id` with `person_id` as its contact | Who owes. Chosen on the draft |
| Bill-to as printed | `bill_to_name`, `bill_to_address`, `bill_to_tax_number`, `bill_to_email` | Fixed when sent or issued |
| Site address | `site_address` | Optional: where the work is |
| About | `about_object`, `about_id` | Optional: the record this document is for, such as a job |
| Title | `title` | Optional, one line |
| Notes for the customer | `notes` | Optional, printed |
| Amounts typed | `tax_mode`: `exclusive` or `inclusive` | Whether line prices were typed without or with tax |
| Totals | `net_total`, `tax_total`, `total`, `tax_by_rate` | Minor units. `tax_by_rate` lists each rate's label, net and tax |
| Currency | `currency` | One per document |
| **Proposed:** customer's reference | `customer_reference` | Their own number for this work, printed. See step 1 |
| **Proposed:** on behalf of | `on_behalf_of_person_id` or `on_behalf_of_organisation_id`, `on_behalf_of_name` | A second party printed under the bill-to. See step 1 |

**Quote only:** valid until (`valid_until`), deposit (`deposit_kind`: `none`, `amount` or
`percent`, with `deposit_value`), the quote it replaces (`replaces_quote_id`), its acceptance
(`acceptance_id`), when it was sent, accepted, declined (with `decline_reason`), withdrawn or
expired.

**Invoice only:** kind (`kind`: `standard`, `deposit` or `final`), the quote it came from
(`quote_id`), its order (`order_id`), payment terms in days (`payment_terms_days`), issue date
(`issued_on`), due date (`due_on`), whether part payments are allowed online
(`allow_part_payments`), reminders paused and why (`reminders_paused`,
`reminders_paused_reason`), and the business's details and bank details as at issue (`business`).
Paid, credited and balance come from its order: balance is total, less paid, less credited.

**A line:** description, quantity (to three decimals), unit (optional, such as "hr" or "m"), unit
price, tax rate (key, label and rate), an optional discount (an amount or a percentage, with a
reason), then line net, line tax and line total. Its `source` says where it came from:

| `source` | Meaning | Can staff edit its words and numbers on a draft? |
| --- | --- | --- |
| `custom` | Typed by staff | Yes |
| `record` | A record for sale (a price-list item, a pass), priced by the host | Quantity and discount only |
| `record`, from a billable record | A job's line taken by "Invoice this job" | No. Staff take it off the draft instead |
| `deduction` | "Less deposit paid", written by the host on a final invoice | No |

A document holds at most 50 lines. No line is negative: money off is a discount.

**Credit note:** the invoice it credits, its lines (some of the invoice's lines, part quantities,
or an amount at one rate), a reason, and how it settles: it takes off what is still owed first,
then gives back what was paid.

### What a person may do

| Permission | Lets a person |
| --- | --- |
| `invoices:write` | Write and change drafts of all three documents |
| `invoices:send` | Send a quote; issue and send an invoice; change a due date; pause reminders |
| `invoices:credit` | Issue a credit note or void an invoice (a person only) |
| `invoices:payments` | Record or reverse a payment taken another way (a person only; restricted) |
| A human admin | Change invoice settings: details, bank details, numbering, tax rates, terms, reminders |

The assistant may draft, and may ask to send or issue, which a person approves. It never accepts a
quote, records a payment, credits or voids.

### What the customer sees

A customer reaches one document by the link in its email, with no account, or all of theirs in My
account under "Invoices and quotes". On a quote they read it, download the PDF, and accept (agreeing
to the business's quote terms with a typed name or a drawn signature, as the business chose) or
decline. On an invoice they read it, download the PDF, see what is paid and owed, pay online, or
read the bank details. They never see drafts, internal notes, discounts' reasons, or another
customer's documents. An organisation's documents are seen by its named contact only.
