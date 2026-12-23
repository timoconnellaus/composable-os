# ADR 1800: A part used on a job comes off the van, by the one who holds it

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
3. **Both tools answer only for a place the caller holds** (`useMine`, `putBackMine`), and are a
   person's own act. They carry a permission, `stockkeeping:use`, as every stock-moving tool
   must: admins and members hold it, and an admin ticks it for an account with another pack's
   role (it is grantable). The rule that moving stock needs the pack's permission is not
   loosened.
4. **The press is sent with a key made on the phone**, so a press sent twice takes the part off
   once.
5. **The job's line is the Jobs pack's.** The phone's picker (`stockkeeping-native-use-part`)
   tells the screen that opened it what was used; the visit's Parts used screen records it as a
   material (`addMaterial`, keyed by the use) and, on Undo, takes that line back
   (`removeMaterial`: the caller's own draft material, voided). The app joins the two blocks;
   neither pack reads the other's records.
6. **The picker stays open** after a part is used, with a search over the van's parts, so several
   parts are added without opening it again (the owner's corrections of 18 December).

## Not decided here

- The two writes are not one batch: the part can be off the van with no line on the job if the
  second call fails. The screen says so and the office sees the use in the part's history; a
  retry is safe. Queuing both for a phone with no signal is piece 7.
- A use is not tied to the job by a relation, only by words (`usedOn`). Costing a job from the
  parts taken for it would need the tie.
- Parts taken at the warehouse by someone who holds no place.

## Consequences

- A stocktake already allows for parts used after they were counted (stage 105), so a use during
  a count ends at the right number.
- A business turns it on for each tradie once: name them as the van's holder, and tick "Stock:
  take parts off a van or place they hold" on their account.
