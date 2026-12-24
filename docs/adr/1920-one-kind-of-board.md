# ADR 1920: One kind of board

Status: accepted, 2026-12-25 (stage 78, step 19). Amends
[ADR 1370](1370-pipelines-follow-ups-and-campaigns.md) decision 1 and
[ADR 1140](1140-archetypes.md) (the staged archetype may leave parts out).

## Context

Three shipped records move through pipelines of stages an admin edits: a deal, a job and a card on
the Pipelines pack's boards. All three run on one behaviour, `stages` (ADR 0100). A deal and a job
take their pipeline, stage, status, closed date and owner from the staged archetype. A card wrote the
same five fields and the same behaviour by hand, because the archetype insisted on a lost reason and a
default pipeline, which a card has no use for. So a fix to the shape reached two boards of three, and
nothing stopped a fourth being written by hand.

## Decision

1. **Every record with the `stages` behaviour takes the staged archetype.**
   `products/test/staged-objects.test.ts` fails for a shipped one that does not.
2. **The archetype leaves out what a board has no use for**: the reason a record was lost, the default
   pipeline and its setting, and the fields a stage may require. Without a default pipeline a record's
   pipeline is required. Deals and Jobs give all three and are unchanged.
3. **A board may use its own words and its own name for a stage**: Pipelines says step, Done, Dropped
   and "Looked after by", and its stage object is `pipelines.step`.
4. **A card takes the archetype.** Its fields keep their names, order, labels and options.

## What stays apart, and why

- **The records.** A job, a deal and a card on a board say different things: the work, the sale and
  where a person is up to. They have different fields, and one person can have all three.
- **Pipelines' own `pipeline` and `step`.** They also hold what moves a card, how long until it is
  quiet, and whether a person has one card or one for each record. The archetype's pair does not, and
  a deal's stage would gain fields nothing reads.
- **Leads and Lifecycle.** Their boards are a list grouped by one fixed choice on the record (ADR
  1051). There are no pipelines and no stages to edit, so there is nothing to share.
- **The two drawn boards.** The admin's list view draws any object's board from its declared fields.
  The Pipelines screen is one the owner agreed, with its own cards and sheet. Joining them would
  change an agreed screen.

## Stored data and going back

No record, field or column changes, so there is no migration and nothing to move. The card's
definition gains the archetype's mark, and two descriptions the assistant reads (status and closed
date) are reworded. Reverting the commit undoes all of it.
