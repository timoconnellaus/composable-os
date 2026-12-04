# ADR 0861: Who oversees a checklist, and a move that needs its checklist done

Status: accepted, 2026-12-04 (stage 59, build step 2: platform pieces P2 to P4). Amends
[ADR 0650](0650-checklists-templates-runs-ticks-and-a-done-run-kept-unchanged.md) (checklists).
Builds on [ADR 0625](0625-restricted-pack-permissions.md) (restricted pack permissions),
[ADR 0425](0425-one-transition-engine-for-stages-and-states.md) (the transition engine) and ADR 0650's host rules, which it
leaves unchanged. No migration: who oversees is read from the declaration, never stored on a run.

## Context
Equipment (stage 59) gives its maintenance records Rostering's checklists (the spec's decision 7,
"inspections reuse Rostering's checklists"). ADR 0650 hard-wired who reads a run, ticks for
someone, adds corrections, changes which checklist a record carries and is told of a missed run as
"who rosters" (`isRosterer`: admins, and `rostering:manage` holders). An equipment manager is not
a rosterer, and a rosterer should not read how an inspection went. Nor could an inspection be held
open until its checklist was done: anything that moved the record's state (its tool, the record
page, a board) could mark it done with the checklist untouched, and a missed run left its record
as it was.

## Decision
- **`checklists.oversees`** (optional): a permission of the declaring pack, which the contract
  requires to be restricted and grantable (as `acknowledge.manage` is). Its **overseers** are the
  active people who are admins, or whom a human admin granted it while an installed pack still
  declares it grantable (`checklists/overseers.ts`: `isOverseer`, `overseers`, `overseenBy`,
  `assertOversees`). They take every place ADR 0650 gave the rosterers for that object's runs:
  reading a run whole (`checklist.forRecord`), ticking or marking done for its person with why
  (`checklist.tick`, `.complete`), changing someone else's tick, adding a correction
  (`checklist.correct`, a run of an object the caller does not oversee is not found), listing runs
  (`checklist.runs` lists only the objects the caller oversees, and refuses one who oversees none),
  changing which checklist a record carries or what it reads it through, ending a record whose run
  has opened (their end closes it as cancelled, anyone else's as missed), putting a holder of one
  in the Trash or back, approving an AI's change of any of these, and seeing the redacted input of
  such a pending action. **Without `oversees`, the rule is ADR 0650's**: who rosters where a pack
  declares it, else the admins. Rostering and Jobs declare none and behave as before; a rosterer
  without the overseeing permission reads none of another object's runs.
- **`checklists.requiredFor`** (optional): states of the object a record enters only once its run
  is done. The transition engine (`records/states.ts`, `assertChecklistDoneFor`) refuses the move
  for every writer, the host included, by every path (a pack's tool, the record page, a board, an
  import), with `checklist_not_done` (a conflict). A record with no run that carries no usable
  checklist moves as before, with a guard in the write's batch that fails it if a run not done was
  made meanwhile; a done run never changes, so it needs no guard. Moving into such a state is not
  "ending" the record (ADR 0650's rule for cancelling a record whose run has opened): the record's
  own person marks it done once its run is. The contract refuses a state the object lacks, a live
  one, or one listed twice.
- **`checklists.onMissed`** (optional): when the minute cron closes a run missed while its record
  is live, the host moves the record to this state in the same batch (`moveMissed` in
  `checklists/runs.ts`), through the engine as any host move. The declaration is the host's licence
  for that one move, whoever else the object's move names; the contract requires a declared move
  into it from every live state, and refuses a state the object lacks, a live one, or one a done
  run is required for. A move the engine still refuses (a pack changed since) leaves the record
  where it is, with nothing of the move written, so the close never fails for ever on it.
- **The missed notice** goes to each object's overseers, one notice per object per minute, never
  twice for a run (its dedupe key), and never a note.
- **Wording (P4)**: the shared checklist operations' descriptions and errors say "the record" and
  "whoever oversees it", not only shifts and rosters. `checklist.forRecord` answers `youOversee`
  beside `youRoster` (the same value, kept for Rostering's blocks).

## Consequences
- Any pack can give its records a checklist overseen by its own managers, held open until done
  and moved on when missed, with no pack code holding the rule.
- Equipment's maintenance (step 4) declares `oversees: "equipment:manage"`, `requiredFor:
  ["done"]` and `onMissed: "missed"`.
- An admin oversees every checklist. Granting the overseeing permission is the one way to oversee
  another pack's runs; granting `rostering:manage` no longer reaches them.

## Proof
`packages/sdk/test/checklists-oversees.test.ts` (the contract), and
`apps/runner/test/checklists-oversees.test.ts` on a fixture pack with Rostering installed (an
overseer reads, ticks for someone, lists, corrects and changes the checklist; a rosterer and
another member cannot; ending a started record or putting it in the Trash refused to its person
and a rosterer, an overseer's cancel closing the run cancelled; an assistant's change of the
checklist waiting, a rosterer's approval refused and an overseer's applying it; done refused by the tool, the record page and the admin until the run is
done, then the person's own; a record with no checklist unchanged; a missed run moves its record
and tells the overseers once, not a rosterer). Rostering's, Jobs' and Daily checklists' suites
unchanged.
