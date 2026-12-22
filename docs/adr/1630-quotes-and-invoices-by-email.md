# ADR 1630: A quote and an invoice by email: the host's invoices mail and the `invoice` attachment

Status: accepted, 2026-12-22 (stage 35, build step 7, the sending part: `quote.send`'s email,
`invoice.send`, the deposit invoice's email, the email gatekeeper's `invoice` attachment).
Reminders are not in this decision or its build. Builds on ADRs
[0429](0429-payments-gatekeeper-verified-events-and-refunds.md) (the host's own mail),
[0574](0574-an-idempotency-key-on-an-email-send.md) (idempotency keys),
[0645](0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md) (an attachment the
gatekeeper makes from checked values, for one queue only),
[0730](0730-quotes-invoices-and-credit-notes-as-core-records.md),
[0731](0731-an-invoice-is-an-order.md),
[0736](0736-accepting-a-quote-is-an-agreement-acceptance.md) (the quote's token) and
[0737](0737-the-shared-pdf-writer-the-invoice-attachment-and-host-mail-purpose-invoices.md) (the
invoice renderer; it decided the `invoice` attachment and the purpose `invoices`, which this ADR
builds and amends). Stage 35's spec:
"Notifications and email", criteria 10, 11, 13 and 15.

## Context

Step 6 sends a quote without an email: it has a number and a link token, and nobody is told.
Issuing an invoice numbers it and starts its order, and nobody is told either. The customer needs
the document as a PDF and, for a quote, the link that lets them accept it. The email gatekeeper
attaches nothing a caller supplies; the one exception so far is a signed agreement, which it draws
itself from checked values for the host's agreements mail alone (ADR 0645).

## Decision

- **A third thing the gatekeeper attaches: `invoice`.** A message may carry `invoice`, the values
  `@composable-os/pdf`'s `invoicePdf` draws (a quote, an invoice or a credit note) and one line for
  the approval card. The gatekeeper checks every value (`validate.ts`: each text one bounded line,
  each amount a whole number of minor units, at most 50 lines, 200 kB in all), draws the PDF when
  the send is applied, and attaches it as `quote.pdf`, `invoice.pdf` or `credit-note.pdf`. No
  caller supplies bytes.
- **Only the host's invoices mail may carry it.** The integration host opens a queue with the new
  purpose `invoices` only from `callAsHost`; the gatekeeper asks the queue (`hostPurpose()`), never
  the message. A person, an extension, an automation, the assistant, MCP, Code Mode and the host's
  other purposes are refused. The message must be one recipient, plain text, with no cc, bcc, HTML,
  calendar or agreement. The fake provider's outbox decides it by the same rule (`fake.invoice`).
- **It is the system's mail.** Host code writes the words from the document (`invoices/send.ts`);
  no AI writes or reads them, so its origin is `system.invoices` and the outbound check never reads
  it. It applies at once unless the deploy-time floor holds it, as an order's confirmation does.
  It is not consent mail: a document someone was sent or owes on is transactional.
- **To the bill-to as printed, and nowhere else.** The address is the document's `bill_to_email`,
  fixed at send or issue. No operation takes an address.
- **After the commit.** The email is sent once the batch that sent or issued the document has
  committed, so it never says a number the database did not keep. A failure never undoes the
  document: the operation's answer carries `email: { status, reason }` (`sent`, `waiting` for a
  person's approval, or `not_sent` with a plain reason), and the reason is a category, never the
  gatekeeper's or the provider's words, which may hold the link.
- **`quote.send`** emails the quote with its PDF and its link,
  `<app's address>/quote/<id>?token=<token>`. The token still exists only in that call. Key
  `quote-send:<quote id>`: one email per quote.
- **`invoice.send`** (`invoices:send`, risk `outbound`; an AI asks, a person approves) issues a
  draft by `invoice.issue`'s rules, then emails the invoice with its PDF. Once the email is handed
  over or waits for a person, the invoice gets `sent_at`, the state `sent` while nothing is paid,
  and a `sent` row in the event log, in one statement. Called again it emails again (key
  `invoice-send:<id>:<version read>`), so there is no separate `invoice.resend`. A void or fully
  credited invoice is refused. An invoice whose email did not go stays `issued`.
- **The deposit invoice** issued as a quote is accepted is emailed the same way, as the host's own
  (no staff account in the log row).
- **The PDF's values** come from one place, `documentPdfValues` (`invoices/document.ts`): an
  invoice prints the business's details, bank details and footer as at issue; a quote as they are
  when drawn. A draft has no PDF. A download draws the same values, so the same bytes.
- **The app's address** reaches core as `IntegrationRuntime.appOrigin`, set by the app's adapter.
  Without it the email goes with the PDF and no link.

## Consequences

- A quote whose email did not go cannot be emailed again: its token is gone and the database fixes
  a sent quote's token hash. The way out today is to revise the quote and send the revision, which
  makes a new link. A `quote.resend` needs a link that can be made again (the customer's page
  work adds links kept beside the record).
- **Amended 2026-12-22, once ADR 1640's record links reached `main`.** An invoice's email now
  carries its link, `<app's address>/invoice/<id>?token=<token>`: `invoice.send` queues a new
  record link in its batch each time it sends, so each email has its own and an older one still
  opens the invoice. The deposit invoice's email at acceptance carries none: the quote's own link
  opens it. A quote can now be given a further link (`newQuoteLink`), so a `quote.resend` no
  longer needs a database change; it is not built here.
- The printed headings are "Quote" and "Invoice" for every business until stage 129's titles
  setting is built (`DOCUMENT_TITLES`).
- Not built: reminders (`invoice.sendReminders`, `invoice.setDueDate`, `invoice.pauseReminders`),
  a credit note's email, a receipt for a recorded payment, and the copies an erase must scrub from
  the gatekeeper's history (step 11).

## Alternatives rejected

- **Core draws the PDF and hands the gatekeeper bytes.** Any caller that can reach the gatekeeper
  could then attach a file. The gatekeeper drawing from checked values keeps "no caller attaches
  anything" true.
- **An outbox table with claims and retries, as the agreement's copy has.** A copy is owed with no
  person watching; a quote or an invoice is sent by a person who reads the answer and can send
  again. It would also need a migration and a way to keep a quote's token, which is deliberately
  kept nowhere.
- **Refusing `quote.send` when email is not set up.** It would stop a business that sends quotes
  another way, and every existing use of step 6. The answer says the email did not go instead.
