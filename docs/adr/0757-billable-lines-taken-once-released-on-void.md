# ADR 0757: `billable`: lines an invoice takes once, released on void

Status: accepted, 2026-12-04 (stage 39, build step 8). Builds on stage 35's drafts, issue, credit
notes and void ([ADR 0730](0730-quotes-invoices-and-credit-notes-as-core-records.md),
[0731](0731-an-invoice-is-an-order.md), [0735](0735-credit-notes-and-void.md)) and on
[ADR 0750](0750-stage-rules-on-host-facts.md) (host facts), which it amends: the host may withdraw a
fact it set. The stage 39 spec planned this as ADR 0755; step 3 took that number, so it is 0757.

## Context
A trades business invoices a job from its lines: the accepted estimate and approved variations on a
fixed-price job, the approved labour and materials on a time and materials job. Jobs keeps the
lines; stage 35 keeps quotes and invoices. Neither may write the other's records, and a line must
never be billed twice: not by two drafts made at the same moment, not by a line voided while an
invoice holds it, not by an invoice voided and the line forgotten (spec, "Step 8"). Labour lines
covering time entries wait for stage 58 step 7 (step 8b); a quote's acceptance moving the job is
step 9.

## Decision
**A declaration, not a hook.** An object declares `billable` (SDK `billable.ts`): what its records
belong to (`of`, a relation to another of the pack's objects: the job), whom an invoice about that
record bills (`billTo`: a Person, and an Organisation with the Person as contact), the read-only
datetime the host sets on it (`invoicedAt`), the fields an invoice line is written from
(description, quantity, unit, price before tax in major units, tax code), the state a record is
taken in (`claimable`) and billed in (`billed`), both moves between them the host's, which records
may be taken by a select of what they belong to (`takes`: a fixed-price job's estimate and
variation lines, a time and materials job's labour and material lines), a read-only text field the
host sets to the invoice holding the record (`invoice`), and a restricted permission of the pack
(`permission`: who sees prices). The contract checks every name and type. Only a shipped pack or
the org's own extension declares it.

**Taking.** `invoice.fromRecord { about, lineIds? }` ("Invoice this job": `invoices:write` and the
declared permission, an admin's or a grant's) makes a draft about the record, billing its
organisation with its customer as contact, else its customer (`no_bill_to` with neither), holding
every record that may be taken now (or those named, each refused by name when it may not:
`not_claimable`, `already_claimed`), in the order they were made. `invoice.addLine` takes a third
source, `{ billable: { object, id } }`, with nothing else but a discount. The invoice line is a
typed line of the invoice (`source: custom`), its words and numbers the record's: the price before
tax converted to the document's tax mode (with the rate's tax added on a document typed with tax,
rounded half up), its rate the record's tax code where it names a live rate, else the default. Its
price before tax is kept (`source_price`), so changing the document between with and without tax
prices it again. A record with no price is refused (`not_priced`, naming it). On the draft its words
and numbers are refused to `invoice.updateLine` (`from_billable`); a discount and its place change.

**The contact need not be linked to the organisation.** Stage 35 requires an organisation's contact
to be someone currently at it (`contact_not_at_organisation`), because a customer sees their
organisation's documents where they are its named contact. A job names a customer and an
organisation with no such link, and the spec bills the organisation with the customer as contact
unconditionally. So for a document about a record whose billable lines declare `billTo`, the
record's own pairing counts as the link: `checkBillTo` accepts the organisation and Person that
record names together, when the draft is made, when staff set the bill-to again, and at issue. It
grants nothing new: the job already shows its customer the work done for that organisation. Any
other pairing (another Person, or a document about no such record) still needs the link.

**The claim.** `core_billable_claim` (migration 1070) has one row per record (primary key object
and record id), naming the invoice, the invoice line and what the record belongs to. It is written
in the draft's batch, after the line (a trigger requires the line on a draft of that invoice), with
the record's `invoice` set as the host. So two drafts can never hold one record: the second is
refused by the operation's read, and by the primary key when both read at once (errors.ts answers
the primary key's text as `already_claimed`). A claim is never changed. Each trigger raises its own
text: a claim onto an invoice no longer a draft (`core_billable_claim_not_draft`, answered as
`document_immutable`) and a changed claim (`core_billable_claim_final`), so neither is told as a line
on another invoice. Removing the line, or deleting the draft,
deletes the claim (before the line, which it names) and clears `invoice`.

**Billed, released.** `invoice.issue`'s batch moves each claimed record to `billed` and sets what
it belongs to's `invoicedAt` when it is empty; a record no longer claimable refuses the issue.
A void, a credit note that credits a line in full (with the earlier ones), or one that leaves the
invoice credited in full, deletes those claims and moves the records back to `claimable`, clearing
`invoice`, in the credit note's batch: unbilled again, for the office to bill again or void. A
credit note for part of a line releases nothing. Once no live issued invoice (not void, not
credited in full) claims a record belonging to the job, `invoicedAt` is cleared; the job's stage
is not moved back, and the person who acted and the admins are told.

**Held while on an invoice.** A platform hook on every move refuses moving a claimed record out of
`claimable` except the host's move to `billed` (`on_invoice`, naming the invoice), so Jobs'
`voidLine` and `editLine` cannot void a line a draft holds. The `invoice` field is written by the
host alone, the pack's own tools included (`billable_invoice`).

**A fact withdrawn (amends ADR 0750).** A write that empties a fact the record's stage requires is
refused, the host's included, except where platform code names the fact it withdraws
(`withdraws`, `by: "host"` only): clearing `invoicedAt` leaves a job in Invoiced.

**Jobs.** `jobs.line` declares `billable` with `jobs:prices`; its `invoice` field shows the invoice.
`unbilled` and the CSV leave billed lines out (as before: only approved lines) and mark a line a
draft holds "on a draft invoice" (a `status` column).

## Consequences
- One migration (1070); no `x_*` table is touched. A job's line names its invoice; the invoice
  line does not name the job's line (the claim does), so stage 35's line columns are unchanged.
- Whole lines only. Progress claims beyond whole lines, a quote made from a job (step 9) and labour
  lines covering time entries (step 8b, `core_billable_cover`) are not here.
- A partly credited line stays billed: the office credits the rest, or bills nothing more of it.
- Tests: `apps/runner/test/jobs-billable.test.ts` (step 8's criteria 1 to 8 with the real pack),
  `packages/sdk/test/billable.test.ts` (the contract), `packs/jobs/test/jobs.test.ts` (unbilled
  and the CSV), `packages/core/test/stage-host-facts.test.ts` (a fact still not emptied otherwise).
