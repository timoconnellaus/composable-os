# ADR 1660: The accounting contract comes back on the connections process, with the fake books; documents go out by the event log

Status: accepted, 2026-12-22 (stage 104 piece S9; stage 61 steps 1 and 6 as rebuilt). Builds on
ADRs [0880](0880-the-accounting-contract.md) (the contract), [0881](0881-the-accounting-connection-is-the-hosts-alone.md)
(the connection is the host's alone), [0882](0882-the-accounting-outbox.md) (the outbox),
[1310](1310-one-target-aws.md) decision 29 and [1314](1314-connections-on-aws-as-built.md) (a
deleted gatekeeper is ported back when a product needs it), [0730](0730-quotes-invoices-and-credit-notes-as-core-records.md)
(the document event log). Specs: [stage 61](../stages/61-accounting-sync.md),
[stage 104](../stages/104-tradies-first-version.md).

## Context

Stage 73 step 9 deleted the accounting gatekeeper, its fake books and the conformance suite with
the Workers, because no product used them. Core's outbox stayed, with nothing to post to and no
test that sent an entry. The trades product's money is invoices, and its first version sends them
to the business's books (stage 104 step 16). Stage 104 names stage 61's "contract, outbox and
fake" as things to reuse; on `main` only the outbox was left.

## Decision

**The contract is a library again, `packages/gatekeeper-accounting`,** restored from history
unchanged in what it says: the types, the hand-written input checks, the refusal codes, `applyWrite`
(currency and lock date first, a reference never written twice, a void only of the host's own
document), what a person reads of a write, the fake books and the conformance suite. It no longer
holds a Worker, a facet or a Durable Object. Its errors and description builder are the payments
library's (`@composable-os/gatekeeper-payments/errors`, `/description`, which gains `list`), not a
second copy.

**The connections process serves it** (`apps/runner/src/connections/modules/accounting.ts`).
`accountingGatekeeper(options)` makes a gatekeeper of any accounting system: every input checked,
each read an observation, each write journalled as `accounting.contact`, `accounting.post`
(auto-approvable: the outbox does the approving) or `accounting.void` (never), claimed before it is
sent and applied once. The books' ref a write named is kept on its journal row and read through a
new optional `Gatekeeper.appliedRef`, which the host's queue already asked for (ADR 0882). A real
system (stage 61 step 8) passes its own `system`, resources and credentials to the same function.

**The fake books are the only system that ships, and only where the fake provider does.** Vendor
`accounting-fake`, catalogue `devOnly` and `implements: "accounting"`, offered under the fake
provider's switch (`INTEGRATIONS_FAKE_PROVIDER`) and never on a host of many clients. Each bound
resource, `accounting-fake://books/<name>`, keeps its own invented books in its own keys in the
client's schema. A released host still has no books to choose. No account with an accounting
system is made, connected or used by this work.

**Documents are queued from the document event log** (`packages/core/src/accounting/documents.ts`,
run by the outbox runner before its sends). An invoice issued queues its customer's contact, then
the invoice under it; a payment applied, a payment reversed, a credit note issued and a refund
confirmed or paid back each queue their own entry, depending on their document. An event is
counted once (`core_accounting_item`, source `invoice_event`, its seq) and the events still to
queue are those with no item, so there is no cursor and no migration. A customer has one contact
reference (`cos:contact:<person or organisation id>:1`). A line goes to its category's account, or
to `invoice_default`; a payment to the clearing account (the provider) or the account mapped for
how it was recorded. An invoice issued before the start date is not queued, nor anything against it.

## Not decided here

- Matching a customer to a contact the bookkeeper already has, and asking a person when the match
  is unsure (stage 61 decision 8); paid in the books (decision 5); a void's request. They are the
  rest of stage 61 step 6.
- Summaries and payouts (step 5), the admin screens (step 7) and a real system (step 8).

## Consequences

- The outbox runner's own tests run again, against the fake, through the real host
  (`apps/runner/test/accounting-outbox.test.ts`, `accounting-documents.test.ts`).
- The "is there work" check reads the event log every minute while the sync is on. It is one
  anti-join on the items' primary key; if the log grows large enough to matter, a cursor column on
  `core_accounting_settings` replaces it (a migration).
- An event whose document has no entry yet waits and is read again next run. Events are read in
  order, so this is the case of a document that could not be queued, which is logged.
