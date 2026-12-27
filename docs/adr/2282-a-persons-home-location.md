# ADR 2282: A Person's home location

Status: accepted, 2026-12-25 (stage 168). Amends ADR
[0910](0910-locations-a-base-record-inside-the-one-organisation.md) with a dated note.

## Context

Stage 64 put a home location on the Person as a screen's default, set by Bookings. Now a plan works
by it (ADR 2281) and a price follows it (ADR 2283), so who may change it matters.

## Decision

**The host keeps it, in `core_person_location`, and no row means the main location.**

1. **A member moves it with `me.location.set`**, for themselves or a child they act for, when the
   business lets them: not at all, not in the first days, not again for some weeks. The rule is
   checked by the host and the answer says the first day they can.
2. **Staff move it with `person.location.set`** whenever they are asked to. It is not counted as
   the member's own move.
3. **It is asked before it is done.** `me.location.get` says what they would pay at each location
   and from which payment.
4. **It never moves by itself**, whatever classes someone goes to.
5. **Joining never moves a home.** `order.start` and `subscription.start` take a `location` for
   somebody new here, and it is kept as their home. Anybody who has a home, who has a membership
   running or holds anything, or who is a child asking for themselves, is refused with
   `home_location` when it is not where their home is, whoever asks: a member, staff or an AI. So
   buying something never changes what they already pay, and an AI's change waits for a person.
   A customer or a visitor can only name a location the public is shown.
6. **An amount is told to whoever pays it.** Where someone else pays for a member, or for a child,
   `me.location.get` says only that they can't change it themselves.
7. Two People merged keep the survivor's home, else the other's. Erasing a Person erases it.

## What was not chosen

- A field on the Person that anyone who edits a Person writes: it would change what someone pays
  without saying so.
- Asking for it at joining: a business with one location has nothing to ask, and the app's picker
  is enough for the rest.

## Consequences

- Reports read it through `rec_person_location`, which has a row for every Person.
- The location a phone is looking at is only the phone's, and is not somebody's home.
