# ADR 1840: A role held to its own records moves a time through one named tool

Status: accepted for the build, 2026-12-24 (stage 104). The owner decided on 2026-12-23 that a
tradie moves their own visit from the phone, with the office seeing who moved what, and that a
visit is offered only times when its whole crew is free (ADR 1780).

## Context

A pack role with a `mine` reach (ADR 0755) reaches a record only through the records naming its
holder, inside a window of days around their times. So that a holder cannot widen what they
reach, the host refuses any write, by such an account or a tool it started, to a field that
decides the reach: who is named, a relation on the path, the live state, and the window's times,
including the record's times the host copies onto them (`staffed.timesFrom`, ADR 0756). A visit's
start and end are such times, so a crew account could not move a visit even inside a tool.

Lifting the refusal for times in general would let a holder push a record's window wherever they
like, and keep reaching it for good. The move has to stay the pack's rule (only an offered time),
a person's act, and on the record.

## Decision

1. **A reach may declare `retime`** on one object: `{ tools, by, at, aheadDays }`. The object is
   the reach's `through` object, or the record its times follow (`staffed.timesFrom`), and the
   reach has a window. `tools` are up to five of the pack's own tools, each a person's own act
   (`humanOnly`), a write, under a permission the role holds. `by` is a read-only field of the
   object naming a user, `at` a read-only datetime, and `aheadDays` is 1 to 366. The contract
   check refuses anything else (`packages/sdk/src/mine.ts`).
2. **The host lets one write through** (`retimes`, `packages/core/src/pack-role-mine.ts`). A
   `record.update` of a record the account reaches may change that object's window times when
   all of this holds, and is refused as before when any of it does not:
   - the call is made by the declaring pack's own code, inside one of the named tools, as the
     runtime recorded it (never read from the input);
   - that tool was called by the limited account itself, as a person: not the assistant, an
     automation, an MCP client or another account's run;
   - the write changes no deciding field other than the window's times: never who is named, the
     state, or a relation on a path;
   - each new time is after now and no more than `aheadDays` ahead;
   - the same write sets `by` to the account and `at` to a time, so a move is never unrecorded
     and never recorded as someone else's. Both are read-only fields, which only the pack's own
     code writes.
3. **Everything else stands.** The record must be reached first (another's record is not found).
   The account's own `record.update` is refused, as is the same write from any other tool, pack
   or caller. A new place is still never created under the limit. What time is allowed is the
   tool's rule; the host only bounds it.
4. **Jobs declares it for the crew's visits**: `retime: { tools: ["moveMyVisit"], by: "movedBy",
   at: "movedAt", aheadDays: 21 }`. `moveMyVisit` (permission `jobs:crew`, a person's own act)
   moves a visit the caller is on, only while it is booked, only to a time `moveTimes` would
   offer for that day: still to come, within 21 days, on the quarter hour, everyone on the visit
   free, inside usual hours, nobody away and the travel gap clear (`move_not_offered`
   otherwise; `move_not_checked` when the host will not answer). It has no "move anyway": going
   past a caution is the office's (`moveVisit`). The visit keeps its length, its whole crew moves
   with it in the one write, and the visit keeps its last move (who, when, from when, and
   `movedVia: phone`). A tradie's move back to the earlier time is recorded as a move too; only
   the office's Undo clears the record.

5. **A pack's own tool reads its own pack's settings under the limit.** `extensionSettings.list`
   naming the calling pack passes when a tool of that pack makes the call; nothing else about
   settings does. The values go to the tool's code, not the account. Jobs needs it so a tradie's
   move, and the times a tradie is offered, keep the business's own travel gap (ADR 1780) and
   not the 30 minutes it starts at.
6. **What the tool holds besides.** A visit whose time has come is not moved, marked or not. The
   write lands only while the visit is still booked (`record.update { while }`, ADR 0865), so a
   visit someone has just set off for stays put. A crew member booked elsewhere between the
   check and the write is still refused by the host's own rule against two places at once, and
   the tool answers that as `move_not_offered`, without who or what.

## Consequences

- A holder can move a record's window only forward of now and inside `aheadDays`, so the days
  around it that they reach move with the visit and no further. A visit moved 21 days out is
  reached again at once only because the holder is still on it.
- The others on the visit are moved by a workmate. They see the new time on their own day, and
  the office sees who moved it. Telling them is not built.
- The rule trusts the named tool's code as it trusts every tool that writes a read-only field.
  A pack that names a tool here has that tool reviewed as a rule of the host would be.
- Whole-day bookings and visits already started are not moved from the phone.
- The visit keeps its latest move only. A second move replaces the first on the visit; each
  write is in the audit log.
- Two moves at once: the last one written stands. If the office moves or lengthens a visit while
  a tradie's move is being checked, the tradie's write can land on top with the earlier length.
  Usual hours, leave and the travel gap are judged at the check and not again at the write; only
  two places at once is held by the database. Accepted for now: the office sees who moved it.
- The contract check requires the reach's path to be the link the times follow, so a declaration
  cannot move a record other than the one the holder's place follows.

## Review

A separate security review (2026-12-24) found no way around the rule, and these, fixed before
merge: the tradie's move used a fixed 30 minute gap (decision 5), a booked visit whose time had
passed could be moved, the booked check could be raced (decision 6), and the contract check did
not tie the path to the link.

## Tests

`packages/core/test/pack-role-mine-retime.test.ts` (the allowed write, each refusal, the
declaration checks), `packs/jobs/test/move-times.test.ts`, and against the real host
`apps/runner/test/jobs-move-times.test.ts` ("a tradie moves their own visit only to an offered
time, and the visit says who moved it").
