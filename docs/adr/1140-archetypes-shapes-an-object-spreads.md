# ADR 1140: Archetypes, shapes an object spreads

Status: accepted, 2026-12-03. Agreed with the owner in the interview "Trades, insurance and law:
what each must do first" (part B). Builds on [ADR 0980](0980-general-and-domain-packs.md)
(decision 3, no parent pack, stands unchanged) and
[ADR 1002](1002-products-built-once-added-to-or-bespoke.md) (additions only add). Built by
[stage 89](../stages/89-archetypes.md).

## Context

The same shapes are written out by hand in several packs. Deals and Jobs each declare a pipeline,
a stage and a staged record with the same fields and the same `stages` wiring, and stage 82's
Pipelines pack is specified as a third copy. A membership, a pass and a course enrolment are each
something a person holds for a period. A class, an appointment and a job's visit are each a booked
time staff work. The next domains (trades now; insurance and law later, see
[`docs/domains/`](../domains/README.md)) add more objects of these shapes. ADR 0980 rejected a
parent pack and a base table for the reason that holds here too: inheritance the contract does not
have, and a second place for rules to hide.

## Decision

1. **An archetype is an SDK function returning part of a manifest**: fields, behaviours (as their
   declarations), record tabs, views, the object role, the default screen binding and, where the
   shape needs them, its set-up objects. A pack's object takes it with `adopt(part, own)`. The
   manifest after adopting is exactly what the pack could have written by hand; nothing is resolved
   at run time and there is no base table. They live in `packages/sdk/src/archetypes/`.
2. **The first four**: staged, held and scheduled are archetypes; parties are a core record
   ([ADR 1141](1141-parties-a-core-record-on-any-object.md)). Each has at least two real examples
   in the code.
3. **Only add.** An object adds fields, states, moves, tabs and views to what it took; naming an
   archetype's own part again is refused by name. Words are the product's (glossary), so a
   "Tenant" or a "Member" is a word, not an override. Cross-shape features are written once against
   the archetype's parts, which holds only if every object that took it still has them.
4. **One version, snapshot-tested.** An archetype has no versions: packs, products and the host
   ship from one repository. Every shipped object's expanded manifest is committed as a snapshot, so
   a change to an archetype shows its exact effect on each object in review. A change that removes
   or renames a field an installed object has is refused as the same change in a pack is.
5. **A mark, and no data moved.** An adopting object carries `archetype: { name, fields }`; `fields`
   maps the archetype's parts to the object's existing field names, so a pack holding data adopts
   without a rename. New objects use the archetype's names.
6. **Two real, agreed examples before an archetype.** A shape that rests only on an unagreed brief
   (an engagement: a job, a matter, a claim; lines; a policy as held) is recorded as provisional and
   not built.

## Consequences

- A new domain object of a known shape starts from one line, and gets the same role, behaviours and
  screen as its siblings.
- An archetype change reaches every object at once, visibly, in one PR. That is wanted for fixes;
  the snapshot is what stops it being a surprise.
- Archetypes are below packs and have no tier: a general or a domain pack may take any of them.
- An object that needs to differ from its archetype in a part it took does not adopt it; it writes
  that object by hand, as today.

## Amended 2026-12-04: a states map (stage 89 step 4)

Scheduled is the first archetype whose adopters' state machines differ by domain: a class is
cancelled by the host or one tool until it ends, an appointment has eleven states and late
cancels, a visit is moved on the way and on site by the crew's tools. Their states, moves and
windows cannot be the archetype's and stay unchanged. So decision 5 gains a second map:

- **A states map.** An object already holding data gives `states: { booked: "scheduled", … }`,
  mapping every one of its own states onto the archetype's state it plays: several may play one
  (an appointment's booked, held while paying and not paid yet are each scheduled), and every one
  of the archetype's is played by at least one. It then keeps its own state
  field and machine (the archetype gives none), and names its live states in the behaviours the
  archetype wired. `adopt` refuses a map naming a state the object does not have, leaving one of
  its states out (one named as the archetype's state, which no other plays, plays that one), or
  leaving one of the archetype's unplayed, where the pack is loaded. `validateManifest` checks
  the mark's map only for what it names (each key one of the object's states, each value one of
  the archetype's), so a mark naming some of the object's states is valid. Where several states play
  cancelled, a crew place follows each of them. The mark carries it as
  `archetype: { name, fields, states }`, the object's state → the archetype's, renamed states only, as for fields, so a feature written
  against the archetype reads a cancelled appointment and a cancelled visit alike. A new object
  takes the archetype's own states and may add to them.
- **Parts the object plays.** An archetype may leave a part to the object's own field, named by an
  option (a class's coach, its room) or, with a states map, its state field: `adopt` checks the
  object declares it, and the mark names it like any mapped part.

## Amended 2026-12-25: staged may leave parts out

Staged required a lost reason, a default pipeline and the fields a stage may require, so a board
without them was written by hand. Each may now be left out, and an adopter may give its own words and
its own name for the stage object ([ADR 1920](1920-one-kind-of-board.md)). A shipped object with the
`stages` behaviour must take the archetype.
