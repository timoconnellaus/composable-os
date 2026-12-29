# ADR 2350: What an event needs, its tickets need, and a pack can ask for something of its own

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 175 step 1). Amends ADRs
[2170](2170-a-thing-says-what-it-needs-and-a-pack-says-what-can-be-needed.md),
[0507](0507-what-the-bookings-review-needed-of-the-platform.md) and
[0552](0552-a-tool-a-person-approves.md).

## Context

A grading can be booked only by the people invited to it. What is sold for an event is its ticket types, so
the event itself was never asked about. An invitation is not something staff should find in the list of
levels and skills a class can need. And a person who presses "Grading for" has made the decision already:
their press must not wait for a second person.

## Decision

1. **`needs.via`.** An object with `needs` may name its relation to a record of the same extension that has
   `needs` too. Whoever buys it is asked for both. An event has `needs`, and its ticket types reach it.
   Both are asked in the same place and with the same refusal, so staff's "Book anyway" passes both.
2. **`needed.called`.** A pack may declare something needed that it asks for itself, and say what a person
   is said to need: "an invitation". Its records are no choice in `needs.choices`, and the refusal never
   gives the name of a record.
3. **A person's own tool may add or take off its own pack's item.** `needs` is a field only a person
   changes (ADR 0507). A tool a person called, or approved, may write it on another pack's record without
   waiting for approval when all of this is so (`onlyOwnNeeds`, `packages/core/src/needs/write.ts`):
   - the write is `record.update` of that one field and nothing else;
   - every item of every other pack is there as it was;
   - an item of its own is added only where all are asked, not any one;
   - who is asked for the others (under an age, new since a day), and whether all are asked or any one,
     stay as the business set them. With no others, its item is asked of nobody fewer (2026-12-29).

   An AI's call, a pack's automation and a write of anything else still wait for a person.

## Considered

- **A rule in the Levels pack when a ticket is bought.** Rejected: a pack hooks no write, and a rule there
  would hold on one screen only.
- **Making the event unlisted.** Rejected: anybody with its link could book it.

## Consequences

- Every ticket type of an invited-only event needs the invitation, one for spectators included. The
  business opens the event to everybody, or staff book the spectator anyway.
- An invitation is asked of everybody, beside all else the event needs. So a grading is not turned on
  for an event that needs any one of several things, or asks only people under an age or new since a day
  (2026-12-29, ADR 2473): staff are told which, and change that rule themselves or let anyone book. The
  event's own rule is never rewritten, and is as it was when the grading is off again.
- Any pack can keep a guest list the same way, with no change to the host.
