# Accounts by Xero against the fake (stage 104 piece S9): pick-up note, 2026-12-22

Branch `cloud/s9-xero-fake`, from `main`. No Xero account was made, connected or used.

## What is built

- **The contract and the fake books are back** (ADR 1660). `main` had deleted them in the AWS move
  (stage 73 step 9), so stage 104's "reuses stage 61's contract, outbox and fake" had only the
  outbox to reuse. `packages/gatekeeper-accounting` is the library as it was;
  `apps/runner/src/connections/modules/accounting.ts` serves it. The fake is offered only where
  the fake provider is.
- **Stage 61 step 6, documents**: `packages/core/src/accounting/documents.ts`. An invoice issued,
  a payment, a reversal, a credit note and its refund go through the outbox to the fake, each
  once, a customer as one contact.
- **Stage 61 step 7, drawn only**: `.kim/mockups/accounts/` (two pages, 1280 and 390 wide), words
  passed through `avoid-ai-writing` (score 0). Not built: the owner agrees the frames first.

## Tests

- `packages/gatekeeper-accounting`: `pnpm exec vitest run` (37, the conformance suite in memory).
- `apps/runner`: `node scripts/bundle.mjs && npx vitest run --config vitest.node.config.ts
  test/accounting-outbox.test.ts test/accounting-documents.test.ts` (11 and 2), with
  `COS_POSTGRES_URL` set.

## Not built

- Step 5, daily summaries and payouts (card sales; the gym needs it, a trades business less).
- The rest of step 6: finding a contact the books already hold and asking a person when unsure
  (decision 8), updating a linked contact, paid in the books (decision 5, migration 1331),
  `accounting.void.request`. A line's category is always `invoice_default`, because stage 35
  leaves `source_category` empty.
- Step 7's screens and their operations (`accounting.options`, `accounting.log`,
  `accounting.issues`), notifications, e2e, the site. The site and docs site say nothing new
  until a real system ships.
- Six of the runner's old accounting test files are still in history only (see the stage's Status).

## Defaults taken, for the owner to change

1. The fake books go with the fake provider's switch (`INTEGRATIONS_FAKE_PROVIDER`), not a
   switch of their own.
2. No migration: an event is counted in `core_accounting_item` and there is no cursor. A cursor
   column is the fix if the event log grows large.
3. A payment received before its invoice's day is dated the invoice's day in the books.
4. A discounted line, or one priced with tax in the price, goes as one unit at its net amount.
5. A bill-to with no person or organisation gets a contact of its own for that invoice.
6. The screens are called "Accounts", with two tabs, "Sent to your accounts" and "Set up". Where
   the page sits in the menu is not decided: stage 61 says Money, which the trades menu lacks.

## Second pull request, branch `cloud/s9-xero-fake-2` (from `cloud/s9-xero-fake`)

Built, each with a test in `apps/runner/test/accounting-documents.test.ts` (7 tests):

- **A customer the books already hold** (decision 8): one contact with the same tax number or
  email is linked; contacts alike only by name wait for a person (`accounting.contacts.pending`,
  `accounting.contact.match`, a person only).
- **A void** is asked for by a person with why (`accounting.void.request`) and always waits in
  Approvals. Nothing is voided by asking.
- **Paid in the books** (decision 5): migration 1960 (`core_accounting_readback`, and
  `readback_at` on the settings), `packages/core/src/accounting/readback.ts`. The runner reads
  the open invoices' payments every 12 hours. `accounting.paidInBooks.list` shows them to staff
  with `invoices:payments`; after recording the payment on the invoice, a person links the two
  with `accounting.paidInBooks.resolve` and it is not sent back, or dismisses it with why.

Not built, in this order:

1. The two Accounts screens from the mock-ups. Their reads are built and tested
   (`accounting.log`, `accounting.issues`, `accounting.options`); the pages themselves need the
   mock-ups agreed first (AGENTS.md, Screens).
2. Telling payments staff of a payment in the books: the line on the invoice page and the daily
   digest. The one press that opens `invoice.recordPayment` filled in belongs to the screen.
3. Stage 61 step 5: daily card-sales summaries and payouts.
4. Updating a linked contact, and the merged contact case.

More defaults taken, for the owner to change:

7. "Accounts" sits under Money, as stage 61 says. A product whose menu has no Money puts it in
   Settings. (The coordinator's call on 2026-12-22, not yet the owner's.)
8. The two mock-ups in `.kim/mockups/accounts/` are the working design for the screens.
9. The migration is numbered 1960, not the spec's 1331: 1331 is below the baseline, and 1890 to
   1910 are held by the trades and gym branches.
10. Recording a payment found in the books takes two steps for now (record it on the invoice,
    then link it), because the one press belongs to the screen that is not built.
11. A payment recorded here that was already queued for the books when it is linked is skipped,
    with the reason kept on its entry; one already sent is refused.
