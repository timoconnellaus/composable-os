# ADR 2345: A coach whose clients pay them directly

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADR [2120](2120-lengths-uses-and-paying-at-the-business.md).

## Context

Some coaches rent space. Their clients book in the business's app and pay the coach.

## Decision

1. **It is a setting on the coach's profile**, for every one to one they give, and only a person changes it.
2. **Booking one shows "Pay Omar directly"** and takes nothing: no card, no pass, no membership. The booking
   is marked as paid to the coach, so it is in none of the business's money lists as owed.
3. **A stand-in must be paid the same way**, or the client would owe someone they didn't agree to pay.
4. **What the coach owes the business is a plan they are on**, as any other. Nothing new is built for rent.

## Consequences

- The business can't charge for a late cancel of one of these. The screen says the coach decides.
- No migration.
