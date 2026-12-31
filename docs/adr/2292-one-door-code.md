# ADR 2292: One door code, shown only to someone who may come in

Status: accepted, 2026-12-25 (stage 169). Builds on
[ADR 0783](0783-a-persons-code-the-rotating-app-code-cards-and-the-pin.md) (the keys of a person's
code).

## Context

Many small businesses have a keypad on the door and one code for everyone. It is sent by message,
kept in old emails and shared with people who have left.

## Decision

1. **The code is kept encrypted** under the host's own secret (`core_door.code_enc`), one for each
   location. Two operations open it: `door.code.get`, for a person with `settings:manage`, and
   `me.getIn.code`, for a signed-in customer who may come in now
   ([ADR 2291](2291-may-they-come-in-now.md)).
2. **It is in nothing else.** Both hide it from their own audit row, `door.code.set` hides it from its
   input and never waits for approval (a waiting change keeps its input), and none of the three is open
   to an AI, MCP, an automation or a pack. No email, alert, log or search holds it.
3. **It is asked for each time.** The phone shows it for 30 seconds, asks again before then, and hides
   it when the app goes to the back or the answer is no. A new code shows on phones that are
   already open within half a minute.
4. **Each showing is written down** (`core_door_event`: who, when, until when), and each person
   stopped with why. Kept 90 days. Staff read it.
5. **Admins are reminded** to change it after a number of weeks (8 to start). The reminder names the
   place and never the code.
6. **The first time in 90 days**, the person reads that coming in with someone who isn't a member
   counts as a warning. Each time they read "Don't pass it on".

## Consequences

- One code for everyone cannot be taken back from one person. Changing it is the only way, so the
  settings make that quick and the app gives everyone else the new one.
- A host whose auth secret changes must set the code again.
- Nothing here opens a door. A door that opens itself is piece 50 of the gym app plan.

## Note (2026-12-26): doors that open by themselves (stage 190)

A location has one way in: staff, the one code, or linked doors. Where it is linked doors the one code
isn't shown, and a person may have a code of their own ([ADR 2502](2502-cards-fobs-and-codes-of-ones-own.md)).

## Note (2026-12-28): a guest's own page (stage 181)

A friend a member brings has no account. Their link shows them the code with a press, while they may come in
([ADR 2412](2412-a-guest-has-a-page-of-their-own-for-one-visit.md)).
