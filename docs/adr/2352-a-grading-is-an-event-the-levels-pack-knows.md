# ADR 2352: A grading is an event the Levels pack knows about

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 175 step 2).

## Context

A grading has a day, a place, a price and people coming, which is an event. It also has levels, invitations
and results, which are the Levels pack's. Neither pack may require the other.

## Decision

1. **`levels.grading` is one record for one event**, made when staff set "Grading for". It keeps the event's
   id, its name and its time, the set and which of its levels, and who can book. The event keeps the rest.
   The Levels pack's part `gradings` is on beside Ticketing and off without it.
2. **An invitation is a record** (`levels.invitation`), and what an invited-only event needs (ADR 2350).
   "Not this time" still lets them book: they may change their mind. Taking it back does not.
3. **A result is a record** (`levels.result`): passed or not yet, for one level, on one day. A pass gives the
   level through the same function staff's Move up uses. It is given once: the same result twice changes
   nothing, the other result replaces it, and undoing one takes back only the level it gave. When a pass
   and a not yet are pressed at the same moment the first recorded stands, and a level the other gave is
   taken back.
4. **A pass needs no grading.** Somebody who missed the day passes from their own page or a class.
5. **Two minutes to undo.** Nobody is told of an invitation or a result until two minutes after, and then
   only if it still stands. A result dated over a month ago is recorded and nobody is told.
6. **A staff note is the staff's** unless "They can read this" is on. A not yet is told only with a note.
   A note first shared after they were told is sent once, and later changes to it are not.

## Considered

- **A field on the event.** Rejected: Ticketing would name levels, for a business that has none.
- **A new kind of booking.** Rejected: tickets, fees, refunds and the list at the door exist already.

## Consequences

- A parent is told their child is invited even where the set hides levels from parents: they bring them.
- "Invite when ready" is by staff to start. By itself, it invites whoever becomes ready the moment their
  last class or skill is ticked.
- "Everybody ready" leaves out anybody with no class in 60 days. They can be invited by name.
