---
title: "Invoices"
description: "Quotes, invoices and credit notes with numbers nobody reuses and documents nobody changes. An issued invoice is an order, paid online or recorded by a person, and put right with a credit note."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Quotes, invoices and credit notes with numbers nobody reuses and documents nobody changes. An issued invoice is an order, paid online or recorded by a person, and put right with a credit note.


## What it is for

A business writes a quote, invoices a company for room hire or a block of passes, records a bank
transfer when it arrives, and puts a mistake right with a credit note. Each document has its
number, the next of its series, and once issued it never changes. Underneath, every issued invoice
is an order, so paying it, refunding it, the places it holds and the passes it grants work as they
do for anything sold.

Quotes, invoices and credit notes are core, not a pack: gapless numbers, documents nobody changes,
tax and an order in one write, and a payment a person records are rules of the host. Whether the
numbering, the tax and the documents are what the business's tax authority expects is for the
business to confirm with its accountant.

## Concepts

- **Draft**: a quote or invoice with no number, changed freely by staff with `invoices:write` (and
  the assistant for them). Its lines are records for sale, priced by the host, or typed lines with
  a quantity, a unit price, a tax rate and an optional discount.
- **Issue**: giving an invoice the next number of its series (`INV-0042`) and making it final. Two
  issued at once get consecutive numbers; one that fails takes none.
- **Tax**: worked out by the host on every line from the business's own rates, rounded half up,
  added on top or taken out as the amounts were typed.
- **An invoice's order**: started in the issuing write, one order line per invoice line, its line
  discounts as staff discounts, the document's tax kept on it. It never expires: it is due on the
  invoice's due date and is overdue after it. It takes no promo code or member's price.
- **Recorded payment**: money a person says they received (a transfer, cash, a cheque, a card
  machine), recorded on the invoice by someone an admin gave `invoices:payments`; never an AI.
- **Credit note**: a numbered document against an issued invoice, for some of its lines or an
  amount at one of its rates. It takes off what is still owed first, then gives back what was paid,
  the way it came.
- **Void**: a full credit note on an invoice nothing was paid on.
- **Billable record**: a record a pack declares an invoice may take as a line, once (a job's line,
  ADR 0757). The invoice line is written from it and the record is claimed with it; issuing bills
  it, and a void or a credit note for the whole line gives it back.
- **Event log**: every issue, send, payment applied or reversed, credit, refund confirmed, paid
  back and void, in order, written in the same write as the event, never changed.
- **Sent quote**: a quote with its number (`Q-0041`) and a link only its customer is given: a token
  of which the host keeps only a hash. It is accepted or declined from that link, withdrawn by
  staff, replaced by a revision, or expires after its valid-until.
- **Quote terms**: the business's own document, attached at the "Accepting a quote" agreement
  point. Accepting a quote is agreeing to them (a typed name, or a drawn signature, as the document
  says), recorded as an agreement acceptance with the quote as it was shown.
- **Deposit invoice**: issued by the host as a quote asking for a deposit is accepted, its tax the
  quote's in proportion to the deposit.

## How the pieces fit

- **Platform code** in `packages/core/src/invoices/`: `drafts.ts` (drafts and their lines),
  `issue.ts` (an invoice issued as an order), `credit.ts` (credit notes and void), `billable.ts`
  (lines taken from billable records), `quoted.ts` (what accepting a quote changes on the record it
  is about), `quotes.ts`
  (sending, the link, acceptance, the deposit invoice), `links.ts` (the customer's link to a
  quote and an invoice, and what its token opens), `schedule.ts` (expiry, each minute), `tax.ts`, `numbering.ts`, `events.ts`, `settings.ts`.
  Accepting a quote goes through the agreements code (`packages/core/src/agreements/accept.ts`).
  Money moves only through the order code in `packages/core/src/orders/`: `createOrder` starts the
  order, stage 34's `applyOtherPayment` records a payment, and the existing refund approval gives
  money back.
- **Tables**: `core_quote` (with its link's `token_hash`), `core_record_link` (an invoice's
  emailed links, by the hash of each token), `core_invoice`, `core_credit_note` and their lines,
  `core_document_counter`, `core_invoice_event`, `core_credit_note_refund`, `core_billable_claim`
  (one row per billable record an invoice holds, so a second is refused), and `invoice_id` and
  `credited` on `core_order`. Triggers refuse any change to an issued document, any number out of
  turn, any change to an invoice's order's price, and anything that would credit more than is owed.
- **Reads for reports**: `rec_quote`, `rec_invoice` and `rec_credit_note` carry numbers, states,
  dates, amounts and the bill-to's ids, never addresses, notes or bank details.
- **Who**: `invoices:write` (drafts), `invoices:send` (send, withdraw and revise a quote; issue;
  part payments), `invoices:credit`
  (issue a credit note, void; a person only) and `invoices:payments` (record and reverse a payment,
  the event log; restricted, a person only). All are admins' by default and granted one by one. A
  line discount also needs `orders:discount`. Everything here is for staff only, but accepting and
  declining a quote, which only the holder of its link does, as its customer: never staff, an AI,
  an MCP client or an extension.

## Main flows

1. **Draft.** Staff write a draft invoice (`invoice.create`, `invoice.addLine`, …) with lines from
   records for sale or typed. Goods are refused: they are sold on an order with a delivery.
   An invoice can also be made from a record's billable lines (`invoice.fromRecord`, "Invoice this
   job"), or take one such line (`invoice.addLine` with `billable`); its words and numbers are the
   record's, a discount aside. This needs the pack's price permission too.
2. **Issue.** A person issues it (`invoice.issue`): the number, the bill-to as printed, the
   business's details and bank details as they are, the due date, and its order, in one write. A
   price changed since a line was added, an agreement the bill-to still needs, or a discount over
   the limit an admin set stops it (the last waits for approval). An AI asks; a person approves.
3. **Get paid.** Online, staff open its order's checkout for the whole balance, or a part when
   allowed (`invoice.allowPartPayments`). A transfer or cash is recorded (`invoice.recordPayment`);
   one entered in error is reversed (`invoice.reversePayment`). The invoice becomes part paid, then
   paid, with its order.
4. **Put it right.** Staff draft a credit note (`creditNote.create`) and a person issues it
   (`creditNote.issue`): what is still owed goes down, and what was paid beyond it goes back, a
   payment made online through Approvals, one taken another way paid back by a person and recorded
   (`order.recordRefund`). A refund a person rejected, or whose approval expired, shows as owed
   back on the credit note and the invoice, and a person asks for it again
   (`creditNote.askRefundAgain`). An unpaid invoice is voided in one step (`invoice.void`), and so
   is one whose every payment was reversed: it is unpaid again.
6. **Approve.** Issuing, a payment, a credit note and a void each name the version of the document
   they were read at, so a person who approves one approves what was asked: the document changed
   since, it is refused.
7. **Quote.** Staff write a draft quote and send it (`quote.send`; an AI asks, a person approves):
   it takes its number, its bill-to as printed and its valid-until, once the business's quote terms
   are published. The customer accepts it from its link (`quote.accept`, with the terms' capture)
   or declines it with a reason (`quote.decline`), and staff are told; a deposit it asks for is
   invoiced at once. Staff withdraw it (`quote.withdraw`) or revise it (`quote.reviseAs`, then send
   the revision, which withdraws the old one). One past its valid-until cannot be accepted and
   expires.
5. **Read.** Staff read documents (`invoice.get` with its money, `invoice.list`, `creditNote.get`,
   `creditNote.list`) and the event log by cursor (`invoice.events`).

## What is built

Stage 35's steps 1 to 6: the PDF writer, the records, numbering, settings and drafts, issuing as an
order, recorded payments and their reversal, credit notes and void, and quotes: sending, accepting
and declining by the link, withdrawing, revising, expiry and the deposit invoice. Stage 39 step 8: invoices made
from billable records (a job's lines), each held once and given back on a void. Stage 104 step 18:
a customer accepting a quote about a job accepts the job and approves the lines quoted.

Not in the code yet: the quote's and invoice's email and PDF attachment, reminders, the final
invoice made from a quote, the customer's pages and My account, the Invoicing pack's price list and
screens, and erase and retention (steps 7 to 11).


## Reference

Generated from the code:

- [Operations](/capabilities/invoices/operations/)
- [Permissions](/capabilities/invoices/permissions/)
- [Behaviours](/capabilities/invoices/behaviours/)
- [Screens](/capabilities/invoices/screens/)
- [Decisions](/capabilities/invoices/decisions/)

The specification is stage 35's, [35-invoices-quotes.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/35-invoices-quotes.md).

This page is [invoices/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/invoices/docs/overview.md), written by hand beside the code.
