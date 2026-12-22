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
from the code and the specs on `main`, with no interview. The five choices under "Choices for the owner" have not been answered by the owner. On 2026-12-22
the recommended answer to each was taken as a **working default**, so the work can go to review;
they are not the owner's decisions, and the owner can change any of them. Build nothing from it
until the status says "spec agreed".

## Status

Every step waits on the owner agreeing this spec.

- **Step 1** — not built — needs: the owner agreeing this spec — The customer's reference and "on behalf of" on documents

- **Step 2** — not built — needs: step 1, stage 39 step 9 — A record's lines carry both, and one path from a quote to its invoices

- **Step 3** — not built — needs: step 2 — The final invoice and its deposit deductions

- **Step 4** — not built — needs: step 1 — Document titles and the reference label as settings, and what a product's setup starts them at

- **Step 5** — not built — needs: step 1, stage 35 step 10 — What a customer owes, in one read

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

## Goal

Every product on the platform writes quotes and invoices with the same records, the same rules and
the same screens. A trades business invoices an agency for a landlord with the agency's work order
number on it. A gym invoices a company for its staff's memberships with the company's purchase
order number on it. Both are the same invoice with different words on it, and the words are
settings the business can change.

## What exists, and what is missing

The model is stage 35's and most of it is built. This stage does not replace any of it.

| Piece | Where it stands |
| --- | --- |
| The three records, lines, numbering, tax, settings, drafts | Built (stage 35 step 2) |
| An issued invoice is an order; recorded payments; credit notes and void | Built (stage 35 steps 3 to 5) |
| Sending a quote, accepting or declining by link, the deposit invoice at acceptance | Built (stage 35 step 6) |
| A job's lines taken onto an invoice once | Built (stage 39 step 8) |
| PDFs by email, reminders, the customer's pages, My account, staff screens | Specified, not built (stage 35 steps 7 to 10) |
| "Quote this job" and acceptance moving the job | Specified, not built (stage 39 step 9) |
| An invoice made from a quote, and "less deposit paid" on the final invoice | Designed in stage 35, **owned by no step** (step 6's note says so) |
| The customer's own number on a document | **Missing** (trades: the agency's work order number; a gym: a company's purchase order number) |
| A second party on a document | **Missing** (trades: "on behalf of" the landlord) |
| The words printed on a document | **Fixed in code** ("Quote", "Invoice", "Credit note") |
| A product's starting settings | **Missing**: every business starts from the platform's defaults, whatever product it runs |
| What one customer owes, across their invoices | **Missing** as one read; the staff customer page needs it |

One clash was found while reading the code. A fixed-price job bills its estimate lines as billable
records (`packs/jobs/index.ts`, `takes`). Stage 35 says "Make an invoice from this quote" copies
the quote's lines. For a job that was quoted, both paths would invoice the same work, and nothing
stops a person using both. Step 2 removes one of them.

## The design

### Rules

1. **One model.** Quotes, invoices and credit notes stay core records. No pack and no product adds
   a quote or invoice object, a second numbering series, or its own tax arithmetic (ADR 0730; ADR
   1490 restates it for products).
2. **A pack supplies lines, never documents.** A pack's object declares `billable`; the document
   takes the line and the host keeps the two in step (ADR 0757).
3. **A product configures.** What differs between products is a setting with a starting value from
   the product's setup, and the business changes it afterwards. Nothing in core or in a pack tests
   which product it is in.
4. **Work is owned in one place.** Where a quote is about a record that has billable lines, those
   lines are what gets invoiced, and the quote is only the offer the customer accepted.

### Step 1: the customer's reference and "on behalf of"

Two optional fields on a quote and an invoice. A credit note prints its invoice's.

**The customer's reference** (`customer_reference`, up to 60 characters): the customer's own number
for this work. Staff type it on the draft; it is fixed when the quote is sent or the invoice is
issued, by the same trigger that fixes the bill-to. It is printed beside the document's number
under a label the business sets (step 4). `rec_quote` and `rec_invoice` carry it, and
`quote.list` and `invoice.list` find a document by it, because an agency that rings up quotes its
own number, not ours. An invoice made from a quote starts with the quote's.

**On behalf of** (`on_behalf_of_person_id` or `on_behalf_of_organisation_id`, never both, and
`on_behalf_of_name` as printed): a second party, printed under the bill-to as "On behalf of
[name]". The bill-to is still the one who owes, gets the email and sees the document. The second
party gets nothing: no email, no link and nothing in My account (ADR 1141, decision 4: being a
party gives no access). The printed name is fixed at send or issue. Erase detaches the person and
keeps the printed name for the retention period, as it does for the bill-to; merge re-points it.

Neither field changes an amount, a state or who may do what. The accounting contract (ADR 0880)
posts an invoice under its bill-to as before, and may carry the customer's reference where the
books have a place for one (stage 61's choice).

### Step 2: a record's lines carry both, and one path from a quote

**The `billable` declaration gains two optional names** (the SDK's `billable.ts`):

- `reference`: a text field of the record the lines belong to. "Invoice this job"
  (`invoice.fromRecord`) starts the draft's customer's reference from it.
- `onBehalfOf: { role }`: one of that record's declared party roles (ADR 1141). The draft's "on
  behalf of" starts as the party in that role, when there is exactly one.

Staff may change either on the draft. Jobs declares both: a new "Customer's reference" field on a
job (the field trades.md's gap table gives to stage 39), and a role a job declares for the party
the work is done for. Jobs stays general: it never says "agency" or "landlord". A product's words
(ADR 0980 decision 5) call the field "Work order number" and the role "Landlord".

"Quote this job" (stage 39 step 9) carries the same two fields onto the draft quote.

**One path from a quote to its invoices.** `invoice.fromQuote { quoteId, kind }` does one of two
things:

- **The quote is about a record with billable lines** (a job). It is `invoice.fromRecord` for that
  record: the draft takes the record's claimable lines by claim, with the quote's id, bill-to,
  reference and "on behalf of". Nothing is copied from the quote, so the work cannot be invoiced
  twice. The quote's estimate lines were approved when it was accepted (stage 39 step 9), which is
  what makes them claimable.
- **The quote is about nothing, or about a record with no billable lines** (a gym's quote to a
  company; a one-off). The quote's lines are copied into the draft and staff edit them, as stage 35
  designed.

Either way `quote.get` reports what has been invoiced against the quote (the totals of its issued
invoices, less what was credited) and what is left. A draft that would take the invoiced total past
the quote's total is allowed and says so on the draft: extra work is real, and on a job it arrives
as approved variation lines.

### Step 3: the final invoice and its deposit deductions

Stage 35 designed this and gave it to no step; this step builds it as designed. Issuing an invoice
of kind `final` that came from a quote adds one `deduction` line per deposit invoice of that quote,
for what that deposit invoice was paid at the moment of issue, with its tax taken off by rate. A
deposit invoice still unpaid is listed for staff to chase or credit and is not deducted. The same
holds when the final invoice's lines came from a job: the deduction follows the quote, not where
the lines came from.

### Step 4: titles, the reference label, and a product's starting settings

**New invoice settings** (a human admin's, as the rest are):

| Setting | Default | Why it is a setting |
| --- | --- | --- |
| The title printed on a quote | Quote | Some trades say "Estimate" to customers |
| The title printed on an invoice | Invoice | In Australia a business registered for GST prints "Tax invoice" |
| The title printed on a credit note | Credit note | In Australia the GST term is "Adjustment note" |
| The label for the customer's reference | Your reference | "Work order number", "Purchase order number" |

A title is what is printed on the PDF, the email's subject and the customer's page. Staff screens
keep the platform's words (Quote, Invoice, Credit note) so the documentation, the assistant and
support all use one vocabulary; the label for the customer's reference is the exception and is
shown to staff too, because it names a field they fill in. Each is stored on a document as it is
sent or issued (an invoice and a credit note keep it in the snapshot they already have; a quote
gains the columns), so changing a setting never rewrites a document already sent.

**A product's setup may start the invoice settings.** Setup already has a `settings` entry for a
pack's settings and for core's general settings (`products/src/setup.ts`). It gains one more
target, `pack: "invoices"`, applied once by the host at first install, as its other entries are.
No new kind of entry is added. It may set: payment
terms, quote validity, deposit terms, the reminder schedule, the three series' prefixes, the four
settings above, the label of the business's tax number, and whether amounts are typed with or
without tax. It may not set tax rates, bank details, the business's name, address or tax number, or
a series' next number: those are the business's own facts, and stage 35's rule that no rate ships
stands (see choice 3). After install the product has no further say. An upgrade never overwrites a
value an admin has changed.

For example, with invented values:

| Setting | Platform default | A gym product | A trades product |
| --- | --- | --- | --- |
| Payment terms | 14 days | 14 days | 7 days |
| Quote validity | 30 days | 30 days | 30 days |
| Invoice title | Invoice | Tax invoice | Tax invoice |
| Credit note title | Credit note | Adjustment note | Adjustment note |
| Reference label | Your reference | Purchase order number | Work order number |
| Tax number label | Tax number | ABN | ABN |

Whether a product shows quotes at all is already configuration: its menu in `product.ts` places the
Invoicing pack's screens or leaves them out, and a role holds `invoices:send` or does not.

### Step 5: what a customer owes, in one read

`invoice.summaryFor { person | organisation }` (staff, `records:read`): the count and total of
their open quotes, their unpaid invoices with each one's balance and due date, the total owed, and
how much of it is overdue. It reads the invoices' orders, so it always agrees with the documents.
The staff customer page (the "Invoices and quotes" record screen on Person and Organisation,
stage 35 step 10) shows it above the lists. It is a read: it is not a statement document, and
statements stay out of scope as stage 35 left them.

## What this stage leaves alone

- Stage 35's steps 7 to 12 (PDF email, reminders, the customer's pages, My account, the Invoicing
  pack, erase and retention) and stage 39's steps 6, 7, 8b and 9 stay with their stages. Steps 7,
  8 and 10 of stage 35 print and show the two new fields once step 1 here is built; whichever
  merges second adds them.
- Progress payments on a fixed-price job (choice 4), statements, recurring invoices, late fees,
  several currencies, a logo on the PDF: out, as in stage 35.
- CRM, follow-ups, text messages and form fields are not touched.

## Choices for the owner

Each has a recommended answer, which the spec above assumes. Working defaults (2026-12-22): the
recommended answer to all five, taken to keep the work moving. None is the owner's decision. An
answer from the owner replaces a default with a dated note here and in ADR 1490.

1. **Who is the bill-to on agency work?**
   - **(Recommended) The agency, with the landlord named "on behalf of".** It matches trades.md
     ("billed to its agency with the agency's number and the landlord's name"): the agency owes,
     gets the email and pays.
   - The landlord, care of the agency. The landlord would be the customer in the books and in My
     account, and the email would have to go to someone who is not the bill-to. That needs a
     "send to" party as well, which this spec does not design.
2. **Do customers ever read the product's own title for a quote?**
   - **(Recommended) Yes, the printed title is a setting**, and staff screens keep "Quote".
   - No: every product prints "Quote", and only the invoice and credit note titles are settings.
3. **May a product's setup suggest a tax rate?**
   - **(Recommended) No.** The business enters its own rates, as stage 35 decided; setup asks for
     them. A wrong rate that shipped would be on real invoices before anyone looked.
   - Yes, as a suggestion an admin must confirm before the first document is issued.
4. **Progress payments on a fixed-price job.**
   - **(Recommended) Leave out for now.** A job's line is invoiced once, whole. Small maintenance
     jobs, which are the first trades customer's work, are invoiced once when done.
   - Add an invoice kind `progress` (an amount or a share of the quote, deducted on the final
     invoice the way a deposit is). It fits the model; it is a second stage of work.
5. **Should the second party ever see the document?**
   - **(Recommended) No.** A landlord wanting a copy gets it from the agency.
   - Yes, by a link of their own. That opens a document to someone who is not its bill-to and is a
     reviewed change (ADR 0402).

## Acceptance criteria

1. A draft quote and a draft invoice take a customer's reference and an "on behalf of" party; both
   are refused a change once the document is sent or issued; the PDF and the customer's page print
   them; `invoice.list { reference }` finds the invoice.
2. The second party has no read of the document by any operation, and no mail about it.
3. Erasing the second party leaves the printed name on an issued invoice and removes it from a
   draft.
4. "Invoice this job" on a job with a customer's reference and one party in the declared role
   starts the draft with both. With two parties in that role it starts with none and says why.
5. `invoice.fromQuote` on an accepted quote about a job takes the job's claimable lines by claim
   and copies nothing; a second `invoice.fromQuote` finds no lines left and makes no draft.
6. `invoice.fromQuote` on a quote about nothing copies its lines; `quote.get` then reports what is
   invoiced and what is left.
7. A final invoice issued after its quote's deposit invoice was paid in part carries one deduction
   line for exactly what was paid, with its tax by rate, and its order's total is what is left.
8. Changing the invoice title setting changes the next invoice issued and no earlier one.
9. A new business on a product whose setup starts the invoice settings begins with those values;
   an admin's later change survives the product's next upgrade; a setup entry naming a tax rate or
   bank details is refused by the product check (`checkProduct`).
10. `invoice.summaryFor` agrees with the sum of the balances of the customer's unpaid invoices'
    orders after a part payment, a credit note and a void.
11. No pack and no file under `products/` defines a quote or invoice object (a lint).

## Suggested build order

| Step | What | Where | Needs |
| --- | --- | --- | --- |
| 1 | The two fields: migration, triggers, drafts, `rec_*`, list by reference, the renderers | `packages/db`, `packages/core/src/invoices/`, `packages/pdf` | The owner agreeing this spec |
| 2 | `billable` gains `reference` and `onBehalfOf`; Jobs declares them; one path for `invoice.fromQuote`; invoiced and left on `quote.get` | `packages/sdk`, `packages/core/src/invoices/`, `packs/jobs` | Step 1, stage 39 step 9 |
| 3 | The final invoice's deduction lines | `packages/core/src/invoices/issue.ts`, `tax.ts` | Step 2 |
| 4 | The four settings; the `invoices` target of setup's `settings` entry and its check | `packages/core/src/invoices/settings.ts`, `products/src/setup.ts`, `setup-check.ts` | Step 1 |
| 5 | `invoice.summaryFor` and its place on the customer page | `packages/core/src/invoices/`, the Invoicing pack | Step 1, stage 35 step 10 |

Migrations and numbers: one migration in step 1 (two tables gain columns; the two update triggers
are amended). ADR 1490 with this spec; ADRs 1491 to 1499 are free for the build.

## Risks

- **Stage 39's step 9 is written against stage 35's copy.** Step 2 here changes what "Make an
  invoice from this quote" does for a job. If step 9 is built first as written, nothing breaks,
  and step 2 then removes the copy path for quotes about a record with billable lines.
- **A label is not a meaning.** A business may set the reference label to something that is not a
  reference. It is their document; the field stays one line of text.
- **Titles and the law.** What a document must be called and must show to be a tax invoice or an
  adjustment note is for the business to confirm with its accountant, as stage 35 says of the rest.

## Pick-up note (2026-12-22)

- Written in one cloud session from the code and specs on `main` at `52f9f61`, with no interview.
  Nothing here is agreed, and no code, migration, `CONTEXT.md` entry or product skill was changed.
- Next: the owner confirms or changes the five working defaults; the spec is corrected to the answers and its status
  set to "spec agreed"; ADR 1490 is accepted or amended; then `CONTEXT.md` gains "Customer's
  reference" and "On behalf of", and `skills/product-tradies` and `docs/domains/trades.md` point
  here for "Invoice to the agency on the landlord's behalf".
- Checked against the code: the tables and states (`packages/db/postgres/baseline.sql`), the
  settings (`packages/core/src/invoices/settings.ts`), Jobs' `billable` declaration
  (`packs/jobs/index.ts`), setup's entry kinds (`products/src/setup.ts`). Not checked by running
  anything: `pnpm stage:status --check` and the stray-names check pass; the rest of `pnpm lint`,
  the type check and the tests were not run, because only two Markdown files changed.
- The screens for these records are being drawn on the branch `cloud/quote-invoice-screens`,
  from "The model in one page".
