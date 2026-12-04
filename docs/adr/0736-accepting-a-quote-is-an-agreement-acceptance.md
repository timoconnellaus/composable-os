# ADR 0736: Accepting a quote is an agreement acceptance: the `quote` platform point, the quote as context

Status: accepted, 2026-12-04 (stage 35, build step 6: sending without the email, accepting and
declining by the link's token, withdraw, revise, expiry, the deposit invoice). Amends ADRs
[0641](0641-agreement-points-a-pack-declares-documents-a-person-attaches.md) (a point the platform
declares on a base record) and
[0642](0642-acceptances-a-record-nobody-changes-and-who-may-agree-for-whom.md) (an acceptance's
`context`, and the channel `link`). Builds on ADRs [0402](0402-staff-and-customers.md)
(audiences), [0428](0428-buying-without-an-account.md) (a token per document, kept as a hash),
[0730](0730-quotes-invoices-and-credit-notes-as-core-records.md),
[0731](0731-an-invoice-is-an-order.md), [0732](0732-tax-worked-out-by-the-host-on-documents.md)
and [0940](0940-a-rate-limit-per-client-address-for-public-operations.md) (public limits). Stage 35's spec: "Step 6 in detail" and its
criteria 1 to 8.

## Context
A business sends a quote, and the customer accepts it online, often with a signature, or declines
it. Stage 44 already gives evidence nobody can change, the copy and the signed PDF; a second,
weaker signature record on the quote was rejected in the spec. Most customers have no account:
they open the quote from the link in its email, as a guest opens an order. Step 7 adds the PDF and
the email; step 6 has to make sending, the token and accepting by it work first, because a quote is
accepted only once sent.

## Decision
- **Sending** (`quote.send`, `invoices:send`, risk `outbound`; an AI asks, a person approves) gives
  the draft the next number of the quote series, fixes the bill-to as printed and its valid-until
  (the draft's, or today plus the settings' validity), moves it to `sent`, keeps the SHA-256 of a
  new 256-bit token (`core_quote.token_hash`, migration 1032) and writes `sent` to the event log, in
  one batch. Refused for anything but a draft, without lines or whom it is for, past its
  valid-until, with a deposit over its total, and while no quote terms are published
  (`no_wording`). The token goes back to host code only (`sendQuote`), for step 7's email: never
  in the answer, the audit, a log or an error. The hash is set once, by the send, and a trigger
  refuses any other change to it.
- **The `quote` point is the platform's**, declared on the base object Quote (`fields/invoice.ts`);
  `agreementPoints` lists base objects' points beside installed packs'. The business attaches its
  quote terms there (Settings, Agreements). Its documents are agreed to once per quote, never per
  person: asking about every point (`me.agreements.due`, the `agree` attention, the customer's
  standing) leaves it out (`PER_DOCUMENT_POINTS`), so publishing quote terms makes nothing due for
  members.
- **Accepting by the link** (`quote.accept`, `quote.decline`): open to the public and to signed-in
  customers (a reviewed change, listed in open-operations.json), `hostInternal`, never queued,
  `mcp: { expose: false }`, `actors: ["human"]`, rate limited per address with a wrong token
  counting (`publicLimit`, `addressCounts: "invalid"`). Staff never decide for the customer: an
  AI, an MCP client and an extension are refused by the actor rule, and a person on the staff by
  `quote_customer_only`. A wrong quote, a wrong token, another quote's token and a quote that is no
  longer `sent` (withdrawn, revised, declined, accepted, expired) are one answer, `not_found`; only
  once the token matches is `quote_expired` said, for a quote past valid-until before the sweep.
  Nothing is written for any of them.
- **The acceptance is the quote's customer's own**: `by: "self"`, for the quote's Person (the
  bill-to Person, or the Organisation's contact Person), no account, the bill-to's email as
  printed (where stage 44's copy goes), and the new channel **`link`** (stage 39 step 4's value;
  whichever builds first adds it, here). The version must be the current version of a document
  attached at `quote`, and the capture its "how" (a typed name; strokes for a drawn document). The
  quote as shown (number, lines, totals by rate, total, valid-until, deposit) is the acceptance's
  `context`, built from the rows read in the accepting call, and `shown_hash` is the SHA-256 of the
  version's hash, a newline and that context's JSON (`shownHash`). The insert trigger now allows a
  `context` only on a document attached at `quote`, and checks `shown_hash` against the version's
  hash only when there is none (SQL cannot hash); a `link` acceptance is by `self` with no account.
  SQLite cannot change a CHECK, so migration 1032 makes the acceptances' table again with its rows,
  its triggers as they were, and the triggers on other tables that name it dropped and made again
  unchanged around the rename.
- **In the accepting batch**: the acceptance (and its signature), the quote `accepted` naming it (a
  trigger refuses `accepted` without the acceptance), the deposit invoice when the quote asks for
  one, stage 44's copy queued by the acceptance's insert trigger, and a notice to every admin and
  to whoever sent the quote. Declining keeps the reason, moves the quote to `declined` and tells the
  same people. Two decisions at once: the second's version check fails it.
- **The deposit invoice** (decision 4) is issued by the host in that batch: a `deposit` invoice of
  the quote, one typed line per rate of the quote with the deposit's share of it and the quote's
  tax at that rate in the same proportion (`depositShares`, ADR 0732), one with no tax for the
  untaxed part; amounts typed with tax, so each line costs exactly its share; due on the deposit
  terms (on issue by default). It goes through `issueInvoice` as staff issues do, as the host's
  (the system's, its event naming no staff account), with the host's org-wide reads of the bill-to.
  Its email is step 7's.
- **Withdraw, revise, expire.** `quote.withdraw` (`invoices:send`) ends a sent quote's token's power
  to decide. `quote.reviseAs` copies a sent quote into a draft naming it (`replaces_quote_id`);
  sending that draft withdraws the old quote in the same batch against the version read, so a quote
  accepted meanwhile refuses the send (`replaced_accepted`, or the version check). `quote.expireDue`
  (the minute cron's `runQuotesDue`, as the system, `automation` actor, `hostStep`) moves every sent
  quote past valid-until (the business's local day) to `expired`, and no other; a quiet minute is
  one indexed read.

## Consequences
- Step 7 only adds the PDF and the email to `quote.send` (and the deposit invoice's email): the
  token is already made and only its hash kept. Step 8's token reads (`quote.view`, `.pdf`) use the
  same lookup.
- An acceptance's channel is now one of five; every reader of it (staff lists, the typed client)
  knows `link`. Stage 39 step 4 uses it rather than adding it.
- An acceptance may carry a `context` for a document at `quote`; stage 43's care consent widens the
  same trigger rule to its own point when built.
- Erase (step 11) must clear a quote's `token_hash` and amend `core_quote_token_fixed` to allow it.
