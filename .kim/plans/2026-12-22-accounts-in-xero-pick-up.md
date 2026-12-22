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
