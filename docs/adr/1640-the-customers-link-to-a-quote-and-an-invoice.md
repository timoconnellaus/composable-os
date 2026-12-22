# ADR 1640: The customer's link to a quote and an invoice: one page, a link per email, read by token

Status: proposed, 2026-12-22 (stage 35, build step 8, the part read by a link's token; stage 104
piece S7). Builds on ADRs [0402](0402-staff-and-customers.md) (audiences),
[0428](0428-buying-without-an-account.md) (a token per document, kept as a hash, and the guest's
order page), [0731](0731-an-invoice-is-an-order.md) (an invoice's money is its order's),
[0736](0736-accepting-a-quote-is-an-agreement-acceptance.md) (the quote's token, accepting and
declining by it) and [0940](0940-a-rate-limit-per-client-address-for-public-operations.md)
(public limits).

## Context
A customer of a business mostly has no account. Stage 35 step 6 already lets the holder of a
quote's token accept or decline it, but nothing let them read the quote first, an invoice had no
link at all, and there was no page. Stage 39 step 6 asks for the same kind of link to a job, with
its own rules: each email its own token, older ones still working, and all ended at once.

The page is reached with no sign-in, so the questions are the ones a guesser, a forwarded email and
a second press of a button ask: can a link be guessed, does it end, what else does it open, and can
an accept or a payment happen twice.

## Decision
- **One address shape, on the host's own address**, as the guest's order page:
  `/quote/<id>?token=…` and `/invoice/<id>?token=…` (`documentLinkUrl`). The email that sends a
  document (stage 35 step 7) writes it. The page sends no referrer and is not indexed.
- **A quote keeps the token `quote.send` makes** (`core_quote.token_hash`, one per sending, ADR
  0736). **Every other link is a row of `core_record_link`** (migration 1970): the record, the
  SHA-256 of a 256-bit token, when it was made and when it was withdrawn. An invoice's email makes
  one (`newInvoiceLink`), and so does an email that sends a quote again (`newQuoteLink`), because
  only a hash of the first token is kept and it cannot be sent twice. Each email has its own, so
  an older email still opens the document, and a later link reads and decides a quote exactly as
  the first does. At most 20 are live for a record; a new one past that retires the oldest. The
  table names an object and a record, so stage 39 step 6's job link uses it and no second table.
- **Reading is three operations open to the public** (a reviewed change, listed in
  open-operations.json): `quote.view`, `invoice.view` and `invoice.checkout`. Each is
  `hostInternal`, never queued, never an AI's or an MCP client's, counts a wrong token against the
  caller's address, and gives one answer (`not_found`) for a wrong id, a wrong token, another
  document's token, a withdrawn link and an old one.
- **What a link opens.** A quote from when it is sent until 90 days after it is accepted, declined
  or lapsed; never a draft, and never once withdrawn (`quote.withdraw`, or a revision sent). An
  invoice from issue until 90 days after it is paid or credited in full; never a draft or a void
  invoice, and never once its links are withdrawn (`invoice.revokeLinks`, `invoices:send`).
- **What it shows** is the document as printed for its customer: the lines, the tax, the totals,
  the bill-to's name and address, the business's details and bank details, and for an invoice what
  is paid and owed. Never the Person's or the organisation's id, an email address, the order's id,
  the record a line was priced from, or a discount's reason.
- **A quote's token also opens the deposit invoice its acceptance issued, and no other invoice**
  (`quoteId` on the invoice operations): the accept page offers "Pay the deposit" without a second
  email. The invoice must name that quote and be its deposit invoice, and the quote must be
  accepted.
- **Once only.** Accepting stays `quote.accept`: it decides a quote only while it is `sent`, in
  one batch, so a second press finds nothing to decide. Paying opens the provider's page through
  the order's own checkout (`openCheckout`): the host says the amount, a repeated press within ten
  minutes opens the same page, an invoice that owes nothing is refused, and only the provider's
  verified confirmation marks anything paid, applied once by its event id (stage 34).
- **The page is one set of parts for both documents** (`apps/app`, `customer-document`): the
  document as paper (the shared `Paper` parts), the pay card, and the wait for the provider. The
  quote page adds the shared agree part (`blocks/web-agree`) for the quote terms.

## Consequences
- An invoice's email needs `newInvoiceLink` (stage 35 step 7); until it calls it, an invoice has no
  link and `invoice.view` opens nothing.
- A link is as private as the email it came in: whoever is forwarded it reads the document and may
  accept or pay. That is the choice ADR 0428 made for an order, and withdrawing is the remedy.
- Ending links when a Person is erased is stage 35 step 11's (erase and retention), not built
  here.
- Not in this step: the PDF download (`quote.pdf`, `invoice.pdf` by token), the signed-in
  customer's `me.quotes.*` and `me.invoices.*`, a visit's time on the page from a pack, and the
  job link with a variation's approval (stage 39 step 6, in `packs/jobs`).

## Working defaults the owner can change
- A link in the address as `?token=`, as an order's, not in the fragment.
- 90 days of reading after a document is settled; 20 live links a record.
- A void invoice's link opens nothing, with the same answer as a wrong one.
- The page pays the whole balance. Where part payments are allowed the operation takes an amount,
  and the page does not offer one yet.
- The invoice page is titled "Invoice"; a printed title such as "Tax invoice" is stage 129's
  setting.
