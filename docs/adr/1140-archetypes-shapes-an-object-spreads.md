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

**Amended 2026-12-03 (stage 89 step 3, the coordinator's ruling at the build).** "Only add"
reads as: the archetype words once only what it words at all. An archetype may leave a field's
label out (held's holder, what is held and its end: a "Member", a "Student"; "Until",
"Expires"), and an object naming that field again may give it only what the archetype left out
(its label, description and readOnly); anything the archetype set (a type, a relation's target,
a label it gave) is refused by name, as `fields.<name>.<property>`. A held object's states are
its own beyond the archetype's `active`, added with `states.add`, so a membership's status lists
Active before On trial (the one change its expanded manifest shows besides the mark).

**Amended 2026-12-03 (stage 89 step 4, the coordinator's ruling at the build).** What the
archetype left out, which an object naming the field again may give, is its words, readOnly, and
a guard the archetype did not set: `required`, `personApproves`; and `renamedFrom` and `default`
for an object that held data under its own names (a class's zone is required, a visit's is not; a
visit's start is a person's to change). The refusal names the property re-set. An archetype's
move, named again by the same `from` and `to`, may likewise be given only what it left out (the
`tools` a crew place's cancel is narrowed to); its `by`, `final` and anything else it set are
refused. The scheduled archetype's only state is `cancelled`, the one a class, an appointment and
a visit share; each adds its first state, the rest and the moves, so their state lists put
Cancelled first, and the visit's Cancelled loses its grey (the archetype's has no colour).

## Consequences

- A new domain object of a known shape starts from one line, and gets the same role, behaviours and
  screen as its siblings.
- An archetype change reaches every object at once, visibly, in one PR. That is wanted for fixes;
  the snapshot is what stops it being a surprise.
- Archetypes are below packs and have no tier: a general or a domain pack may take any of them.
- An object that needs to differ from its archetype in a part it took does not adopt it; it writes
  that object by hand, as today.
