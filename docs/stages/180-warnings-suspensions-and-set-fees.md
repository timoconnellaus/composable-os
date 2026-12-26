# Stage 180: Warnings, suspensions and set fees

Read first: [`AGENTS.md`](../../AGENTS.md), [stage 146](146-on-hold.md) (On hold),
[stage 160](160-joining-fees-and-late-payments.md) (an amount on someone's next payment),
[stage 179](179-house-rules-gear-and-good-to-know.md) (house rules) and ADRs
[2060](../adr/2060-one-place-that-says-whether-a-person-may-book.md) to
[2062](../adr/2062-the-emails-of-a-hold.md) and
[2201](../adr/2201-an-amount-waits-for-the-next-payment.md).
New: [2400](../adr/2400-a-warning-is-a-record-and-the-steps-are-the-businesss.md),
[2401](../adr/2401-bookings-lost-and-given-back.md) and
[2402](../adr/2402-the-business-ends-a-membership.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

Somebody breaks a house rule. Staff write down what happened, the business's own steps say what
follows, the person is told in plain words and can answer, and all of it can be taken back.

Drawings: `.kim/mockups/gym/running/index.html#warning-1` to `#warning-6`.

## What is built

1. **Give a warning**, from a person: which house rule, what happened (private), a photo if one is
   needed, then what happens next: only write it down, warn, suspend, or end the membership. The
   business's steps are picked first, and staff can choose another.
2. **Steps**: the 1st time, the 2nd, the 3rd and so on. Each says what happens (warn, suspend, end
   the membership, ask an owner) and, for a suspension, how long and what becomes of bookings. What is
   older than so many months does not count, nor does what was only written down or taken back.
3. **A suspension is a hold** (stage 146) of the kind `suspended`. Before it starts staff see what it
   does: the bookings, the door, the payments and when it ends. Bookings are given back (they can book
   other times after it), lost, or kept. Payments of what they hold stop, or keep going where the
   business allows that. A parent's suspension leaves their children's memberships alone.
4. **The message** is written ready and staff can change it: what it is about, what follows, until
   when, and how to answer. For a child it goes to their parents or guardians.
5. **They read it in My account**, under Warnings, on the website and in the app, with "Tell us your
   side". Staff answer on the person's page. A step can be **taken back**: the hold ends, payments
   start again, a fee comes off, and bookings that still have a place are booked again.
6. **Set fees**: the business's list (a lost fob $25, a late pick-up $15 for each 15 minutes). Staff
   add one to a person with a note. They are emailed, and it goes on their next payment (ADR 2201).
7. **End the membership**, today or from a later day: payments stop then, bookings after it are
   cancelled, staff choose what is paid back, and "can't join again" holds until staff let them back.
8. **History** on the person's page: who, when and what. Only staff who may put people on hold
   (`people:hold`: an owner, and managers an owner gave it to) see it, never every coach.

### Who can read what

| | The person, or their parent | Staff with `people:hold` | Other staff |
| --- | --- | --- | --- |
| The rule, what follows, until when, the message, the answers | yes | yes | no |
| What happened (the private note), the photo | no | yes | no |
| Something only written down | no | yes | no |
| That they are on hold, and until when | yes | yes | yes |

### Words

"Give a warning", "What happened", "Only write it down", "Just warn", "Suspend for 2 weeks", "Mark
can't book or get in, from now", "3 bookings are cancelled", "Tell us your side", "Take it back",
"Can't join again", "Let them join again".

## Settings (Settings, Warnings and fees)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Steps | 1 to 10, each: warn, suspend (days, bookings), end the membership, ask an owner | warn, warn, suspend for 2 weeks with bookings given back |
| They stop counting after | 1 to 60 months, or never | 12 months |
| Payments while suspended | stop, keep going | stop |
| Set fees | a name, an amount, and for each so many minutes | none |
| Who can suspend, end a membership and take a step back | an owner, or managers too | an owner |

Set fees and "keep going" say to ask a lawyer first. A business that sets none charges nobody.

## Not here

Warnings made by themselves from cameras or doors; a fee nobody pressed for; a suspension from one
location only (a class has no location on main until stage 168); a message as a text or a phone alert.

## Done when

1. A 3rd warning inside 12 months offers a suspension; a 3rd inside 13 months does not when the first
   is too old to count.
2. Taking a suspension back books again what still has a place, and says which does not.
3. A suspended parent's child can still train, and the child's payments go on.
4. The private note and the photo never reach the person, an AI, or staff who may not see them.
5. A membership ended by the business ends on its day, and "can't join again" refuses a new one until
   staff let them back.

6. Payments stay stopped for as long as any suspension that stops them stands, and an end or a pause the
   provider didn't confirm is never said to be done.

## Suggested build order

1. The host: the record, the steps, giving one, taking it back, set fees, ending a membership.
2. Bookings: a booking lost, and one made again.
3. The screens for staff, the website and the app.
4. The demo gym and the docs.

## Status

- **Step 1** — built — PR #1379 — The host: the record, the steps, giving one, answers, taking it back, set
  fees and ending a membership (ADRs 2400 to 2402, migration 2600)

- **Step 2** — built — PR #1379 — Bookings: a booking lost in a suspension, and one made again

- **Step 3** — built — PR #1379 — The staff's screens and settings, and Warnings on the website and in the app

- **Step 4** — built — PR #1379 — The demo gym, the docs and the pictures
