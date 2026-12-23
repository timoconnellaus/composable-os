# ADR 1386: A job's quote is core's quote, written from the job's estimate lines

Status: proposed, 2026-12-22. Written by the builder of
[stage 104](../stages/104-tradies-first-version.md) step 5 (piece J3) and not yet agreed by the
owner.

Builds on [ADR 0730](0730-quotes-invoices-and-credit-notes-as-core-records.md) (quotes are core
records), [ADR 0736](0736-accepting-a-quote-is-an-agreement-acceptance.md) (the customer accepts
by the link), [ADR 0757](0757-billable-lines-taken-once-released-on-void.md) (a job's lines are
billable) and [ADR 1380](1380-a-trades-settings-and-price-list-in-jobs.md) (the deposit setting
and its limit as words). Read with ADR 1490 on `main` (proposed), decision 4: a quoted job is
invoiced from the job's lines, and the quote's lines are copied nowhere.

## Context

A trade business quotes most of its bigger jobs. Core already has the quote: its number, its
deposit, sending, the customer's link, acceptance and the deposit invoice. Jobs already has the
lines of what is quoted (estimate lines) and the fact that a job was accepted, which stages wait
on. Stage 39 step 9 said a quote would be written from the job's estimate lines and that
accepting it would move the job, and left it unbuilt.

Two things were open: where the quote's lines live while it is being written, and how the job
hears that its customer accepted.

## Decision

1. **Jobs keeps no quote record, no quote id and no acceptance of its own.** A job's quote is the
   core quote about the job (`about`), found again by that each time.
2. **Jobs supplies a quote and never writes one.** A pack's tools run as the pack's own account,
   which does not hold `invoices:write` (admins, and whoever an admin grants). That is the
   host's rule and it stays. `quoteFor` is a read: it answers the input of `quote.create` for a
   job, and the person who may write quotes calls `quote.create` with it. Jobs' manifest lists
   `quote.get` and `quote.list` and no other quote operation.
3. **The job's estimate lines are the one place a quote for a job is written.** `quoteFor`
   answers them as typed lines before tax, and says whether the job's draft or sent quote still
   carries them. So what the customer accepts and what the job later bills are the same lines.
4. **The price list feeds the estimate lines** (`addPriceListLine`): a type of work's name and
   fixed price, or a price given for this job where the type has none.
5. **The deposit is core's deposit on the quote.** `quoteFor` supplies the business's usual one
   (the `deposit` and `depositAmount` settings); one quote's is changed with `quote.update`.
   `jobQuote` says what a deposit comes to on the quote and warns where it is over the state's
   limit for home building work at that price, for the quote's own deposit or one being
   considered. It is a warning and never a refusal, because Jobs does not know which jobs are
   home building work. The figures are the three ADR 1380 has, applied by price where a state's
   limit depends on it.
6. **A job catches up with an accepted quote through `followQuote`.** It reads the accepted
   quote, sets the job's Accepted fact as the quote's (`acceptedBy: quote`, the time the customer
   accepted, the quote's number), approves the draft estimate lines the quote carries, and moves
   the job to the next stage of its pipeline that needs the job accepted. An acceptance the
   office recorded first stands. A decline moves nothing: whether the job is lost is the office's
   to say.

   *Amended 2026-12-24:* `followQuote` is gone. The host sets the fact and approves the lines in
   the acceptance's own batch, by the job's `quoted` declaration, and an automation of Jobs moves
   the job on ([ADR 1850](1850-a-customer-accepting-a-quote-accepts-the-record-it-is-about.md)).

## Consequences

- A trades quote and a gym quote are the same record, read by the same screens and the same
  customer page.
- Writing a job's quote is two calls by a screen or the assistant: `x.jobs.quoteFor`, then
  `quote.create` as the person. A first cut had one tool that called `quote.create` itself; the
  host refused it, as it should. One call would need a core `quote.fromRecord` beside
  `invoice.fromRecord`, with `billable` saying which lines a quote takes. That is platform work
  and the owner's to ask for.
- Keeping a draft in step after the job's lines change is the caller's: `quoteFor` says the
  draft is out of step and supplies the lines again.
- `followQuote` is called by a person or the assistant, or by a screen that shows the job. The
  host does not call it when the customer accepts. Stage 39 step 9 asks for that to happen in
  the acceptance's own batch, which needs the host to know what a pack wants done when a quote
  about its record is accepted. That is platform work for whoever builds the customer's page
  (stage 104 step 6); `followQuote` is then what the declaration replaces.
- A job line is matched to a quote line by its words, quantity and price, because a quote line
  keeps no pointer to the job line it came from. A pointer would need a column on the quote
  line, so a migration. Lines the accepted quote does not carry stay drafts and are counted.
- The quote's valid-until is left to the invoice settings' validity, counted from the day it is
  sent. Jobs' own `quoteValidDays` setting (ADR 1380) is read by nothing here; one of the two
  should go.
- Staged payments (`stagedPayments`) are not built: stage 129 leaves progress payments as a
  choice for the owner.
