# ADR 1850: A customer accepting a quote accepts the record the quote is about

Status: accepted for the build, 2026-12-24 (stage 104 step 18). The owner went through the Tradies
CRM recordings on 2026-12-22 and agreed them; in one, a customer accepts on their phone and the job
is ready to book with nobody at the office touching it.

Builds on [ADR 0750](0750-facts-only-the-host-sets.md) (facts only the host sets),
[ADR 0757](0757-billable-lines-taken-once-released-on-void.md) (a job's lines are billable) and
[ADR 1386](1386-a-jobs-quote-is-cores-quote.md) (a job's quote is core's quote), whose decision 6
it replaces.

## Context

A job's stages wait on facts, and Accepted is one. A customer accepts a quote on the quote's own
page, which core serves. Jobs heard of it only when somebody ran its `followQuote` tool, and that
tool could not work: the accepted fact is the host's to write (ADR 0750), so on a real host the
write was refused. Its tests stood a fake host in and did not see it.

ADR 1386 named the answer: the host has to know what a pack wants done when a quote about its
record is accepted.

## Decision

1. **An object declares `quoted`.** It names the read-only fields the host sets on the record when
   a quote about it is accepted: when (`acceptedAt`), by which way (`acceptedBy`, a choice and its
   value) and how (`acceptedHow`, the quote's number).
2. **`lines` names the lines the quote was written from**: another of the pack's objects, already
   `billable` to this one. A line that says what a line of the quote says (its words, quantity and
   price) moves to its `billable` state, so it can be invoiced. Each quote line approves one line at
   most, and a line approved already takes its own first. A line added after the quote went out
   stays a draft, and so does one the quote took money off: it would be billed at its full price,
   so the office sees to it.
3. **The host writes both in the acceptance's own batch**, as its own change: the customer reads no
   job. Either the quote is accepted and the job says so, or neither.
4. **It never refuses the customer.** A record that is gone, or already accepted another way (the
   office took a phone call), is left as it is. A job in a stage since put in the Trash is accepted
   where it is. When the office changes the job or one of its lines at the same moment, the
   acceptance reads again and runs on what is there (`readAgain`, up to three more times).
5. **Nothing else is the host's to decide.** Moving the job to its Accepted stage is an automation
   of Jobs, since the stages are the business's own. A decline, a withdrawal and an expiry change
   nothing on the job.
6. **Only shipped packs and the organisation's own extensions declare it**, as with `billable`: it
   writes on a customer's word.

## Consequences

- `followQuote` is gone, and `jobQuote` no longer says a job has yet to catch up.
- A quote written by hand about a job, with lines that match none of the job's, still accepts the
  job. It approves no lines, and the office approves them.
- A quote for a record of a pack that declares no `quoted` behaves as before.
- Another product gets the same by declaring it: nothing in core names Jobs.
