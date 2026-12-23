# ADR 1870: A numbered field, the few facts an object declares, and the booking link in a text

Status: accepted, 2026-12-24 (built with stage 104 step 18, the CRM, from the recordings the owner
agreed on 2026-12-22). Adds to [ADR 1370](1370-pipelines-follow-ups-and-campaigns.md) (what a card says
about the record that put it there), [ADR 1471](1471-message-blanks-in-a-staff-members-text.md)
and [ADR 1320](1320-a-persons-texts-as-one-history.md) decision 14 (the details of a text).

## Context

The agreed boards say more about a job than its title: "Job J-1884", the visit coming up and who
goes, or the customer's last job and what was paid. The board is the Pipelines pack's, which names
no other pack, and `record.brief` knew only a record's title, stage and order. A job had no number
at all. The agreed reminder also ends with the page where the customer books.

## Decision

1. **A text field may be numbered** (`numbered: { prefix: "J-", from: 1001 }`). The database gives
   each record the next number from a sequence of its own as it is made, in the same write, so two
   made at once never share one. Nobody can write it, a pack's own code included. Records that were
   there before the field get numbers when it is added, in no promised order. A write that fails
   leaves a gap. The field is read-only, plain text, and cannot be made numbered, or stop being,
   once it exists. A client moved to another host takes the sequence with it, so a number is never
   given twice, that of a deleted record included.
2. **An object may declare its brief**: which field is its number; which of the pack's objects hold
   its appointments (when each starts and ends, the states that still count, and who goes); and
   which related records stand for it when it has no lines of its own (a service: the next job,
   else the job it came from; one in the Trash is passed over).
3. **`record.brief` answers from the declaration**, through the reader's own visibility. An
   appointment the reader may not see is not said. What was paid is asked only of a related record,
   less what was refunded, and only for a person who may read invoices.
4. **The pack that shows it names nobody.** Pipelines draws the number, the appointment and the
   payment for whatever record a card is about.
5. **`{booking link}` is a detail the host fills**: the business's own site and the page on it
   where a customer books (`bookingPage`, beside the site in Settings, Routine email; a person's to
   set). It is offered only when that page is set. A text that holds it when it is not set does not
   go, and says why. The page is a path on the business's own site, so a text cannot be made to
   link anywhere else by it.

## Considered

- **The next number as the highest plus one.** Two records made at once would take the same one.
- **Pipelines reading Jobs' tools.** It would then name another pack, and a gym would carry it.
- **The booking link as a blank of the service.** Every pack with a reminder would declare its own,
  and a blank may not hold a link (ADR 1471).

## Consequences

- A number says roughly how many records a business has made. A customer sees it only where a pack
  shows it to them.
- A service booked before this shipped says the last job, not the next.
- The booking link has no person in it: somebody who opens it books as anyone does, and the host
  matches them as [ADR 1860](1860-a-booking-form-makes-a-job.md) says.
