# ADR 1490: One quote and invoice model, which a product configures

Status: proposed, 2026-12-22. Not agreed by the owner. Written with
[stage 129](../stages/129-shared-quote-and-invoice-model.md), which is a draft. Builds on
[ADR 0730](0730-quotes-invoices-and-credit-notes-as-core-records.md) (quotes, invoices and credit
notes as core records), [ADR 0757](0757-billable-lines-taken-once-released-on-void.md) (billable
lines), [ADR 0980](0980-general-and-domain-packs.md) decision 5 (wording is configuration)
and [ADR 1141](1141-parties-a-core-record-on-any-object.md) (parties).

## Context

Quotes, invoices and credit notes are core records (ADR 0730), and a pack hands its lines to an
invoice through `billable` (ADR 0757). Two products now need them. A trades business invoices an
agency for a landlord, quoting the agency's work order number. A gym invoices a company, quoting
its purchase order number. Each could be met by a field or an object of the product's own, and
the two products would then disagree about what an invoice is.

Reading the code for stage 129 also found two ways to invoice a quoted fixed-price job: stage 35's
copy of the quote's lines, and the job's estimate lines taken as billable records.

## Decision

1. **No pack and no product defines a quote, an invoice or a credit note**, a numbering series or
   tax arithmetic of its own. What a product needs that the core records lack is added to the core
   records for every product.
2. **Two optional fields join the quote and the invoice:** the customer's reference, and an "on
   behalf of" party printed under the bill-to. The second party has no access to the document.
3. **A `billable` object may name where both come from** on the record its lines belong to: a text
   field, and a party role.
4. **Where a quote is about a record with billable lines, invoicing it takes those lines by claim
   and copies nothing.** A quote about nothing else is invoiced by copying its lines.
5. **What differs between products is an invoice setting**: the titles printed on the three
   documents and the label of the customer's reference join the existing terms, validity and
   reminder settings. A product's setup may give these a starting value at first install, through
   the `settings` entry it already has. It may
   not set tax rates, bank details, the business's own details or a next number.

## Consequences

- A trades invoice and a gym invoice are read by the same screens, the same reports and the same
  accounting sync.
- Jobs gains a general "Customer's reference" field and a party role for whom the work is done
  for; a product's words name them.
- Stage 39 step 9 and stage 35's `invoice.fromQuote` are read with decision 4.
- A business that changes a title changes its next document, never one already sent.

## Open

The five choices in stage 129, "Choices for the owner". Their recommended answers are working
defaults from 2026-12-22, not the owner's decisions. This ADR is amended, with a dated note,
when they are answered.
