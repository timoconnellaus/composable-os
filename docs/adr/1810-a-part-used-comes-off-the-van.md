# ADR 1810: A part used on a job comes off the van, by the one who holds it

Status: accepted for the build, 2026-12-23 (stage 104; the crew app's first version, piece 5).
The owner agreed the flow in the crew click-through ("Use a part and take photos"): a tradie on
site picks a part from their van, says how many, and the van's number drops, with Undo.

## Context

Stock moves only when a record enters a state, through a tool a person calls with the pack's
permission (ADR 0681), and a place's number is the host's (ADR 1387). Until now the only move the
Stock pack declared was a stocktake's. A material on a job is the Jobs pack's line, typed in
words, and touched no stock. A crew account holds a pack role of Jobs, so it has none of Stock's
permissions; it reads and counts its own van through the tools every staff account may call. One
pack's block may not import another's.

## Decision

1. **A use is a record of the Stock pack** (`stockkeeping.use`): the part, the place, how many,
   what it was used on in words, who and when. It is made only by the pack's tool; entering
   `used` takes it off the place in the same batch, as a ledger row of kind `used`. The host
   refuses more than the place holds.
2. **Putting one back is a record of its own** (`stockkeeping.putback`), once for a use and only
   by the one who used it, for ten minutes (U20). It adds to the place as a row of kind
   `returned`. Nothing in the ledger is changed or removed. A declared `add` may now write
   `returned` as well as `received` (`packages/sdk/src/stock.ts`).
3. **Both tools answer only for a place the caller holds** (`useMine`, `putBackMine`; someone
   taken off the van can no longer put a part back on it), and are a person's own act. They carry a permission, `stockkeeping:use`, as every stock-moving tool
   must: admins and members hold it, and an admin ticks it for an account with another pack's
   role (it is grantable). The rule that moving stock needs the pack's permission is not
   loosened.
4. **The press is sent with a key made on the phone**, so a press sent twice takes the part off
   once. The phone keeps the key for that part and place until the host has answered, through
   the sheet and the picker closing, for as long as the screen that opened the picker is open;
   a press with no answer shows on the picker with Try again. A key sent again is answered as the use that was made: the
   tool returns how many came off the place, and the phone shows and records that number, not
   the one on the button. A use the host refused took nothing: the phone's next press is a new key, and
   the old one sent again would take the number asked for then. The same key for another part or place is refused.
5. **The job's line is the Jobs pack's.** The phone's picker (`stockkeeping-native-use-part`)
   tells the screen that opened it what was used; the visit's Parts used screen records it as a
   material (`addMaterial`, keyed by the use) and, on Undo, takes that line back
   (`removeMaterial`: the caller's own draft material on a job they are on, voided). The app
   joins the two blocks; neither pack reads the other's records.
6. **Undo takes the part off the job first, then puts it back on the van.** If the job refuses
   (the office has approved the line) the part stays used on both and the screen says why. Each
   part used keeps its own Undo until just before the ten minutes end (`useMine` answers the
   time), so the job's line is not taken back for a part the van would then refuse. An Undo
   that took the part off the job and has not reached the van stays on the picker as "not back
   in the van yet" with Try again, past the ten minutes; should the van refuse it (the holder
   was taken off it in between), the picker keeps saying the part is not back, with why.
7. **The picker stays open** after a part is used, with a search over the van's parts, so several
   parts are added without opening it again (the owner's corrections of 18 December).

## Not decided here

- The two writes are not one batch: the part can be off the van with no line on the job if the
  second call fails. The picker and the Parts used screen then say the part is not on the job
  yet, with Try again, which is safe to press (the use's id is the job's key). That is kept
  while the screen is open, not through the app closing; the office sees the use in the part's
  history either way. Queuing both for a phone with no signal is piece 7, and is the
  real answer to every case here where one write lands and the other does not: until then the
  phone remembers them only while the visit's Parts used is open.
- A use or a put-back that has moved stock can still be put in the Trash by an office account
  with the right to write records, which frees its key (issue #1084). The crew role cannot.
- A use is not tied to the job by a relation, only by words (`usedOn`). Costing a job from the
  parts taken for it would need the tie.
- Parts taken at the warehouse by someone who holds no place.

## Consequences

- A stocktake allows for parts used after they were counted (stage 105). The gap that stage
  records stays: a use made in the moment Finish is pressed can be overwritten by the count, and
  tradies using parts through the day make that likelier than it was.
- A business turns it on for each tradie once: name them as the van's holder, and tick "Stock:
  take parts off a van or place they hold" on their account.
