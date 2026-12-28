# ADR 2170: A thing says what it needs, and a pack says what can be needed

Status: accepted, 2026-12-25 (stage 157). Builds on
[ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md) (`ages` and `agesOf`),
[ADR 2070](2070-levels-and-skills-are-one-list.md) (levels and skills) and
[ADR 0980](0980-general-and-domain-packs.md) (a general pack requires no other).

## Context

A class type, a one to one, a plan and a pass each want the same question asked: does this person have
this level or higher, or this skill? Levels are the Levels pack's records. Bookings and Memberships must
not require that pack, and the host may not know its names.

## Decision

1. **Two declarations that never name each other.**
   - `needs: { field }` on what needs something. `needsField()` gives the field: one document,
     `{ match, under, items: [{ of, id, upTo? }] }`. `match` is `all` or `any`; `under` is an age, or
     nothing for everyone; `upTo` is the highest level that will do.
   - `needed: { by, as, person, states, until?, in?, order?, from? }` on what somebody can have. It names
     the record that says a person has it, the states in which it counts, the day it runs out, the group
     and order it is in, and where people get it.
2. **The host reads both** (`packages/core/src/needs/`). In an ordered group a person is at the highest
   level they hold, as the Levels pack says. A skill counts until the day it runs out.
3. **An item of a pack that is not here is not asked.** An item whose record is gone can't be had, so what
   needs it stays shut and staff are told to change it.
4. **A record something needs is held out of the Trash**, by the rule ADR 1340 has for refs: the refusal
   names what needs it. Putting a whole set in the Trash asks for each of its levels and skills.
5. **A write is checked.** The host refuses a need for something that is not here, the same thing twice, or a
   range that runs backwards or across two sets. An AI's change to who can book waits for a person.
6. **Two reads.** `needs.choices` lists what can be needed, for a settings screen. `needs.check` says what
   some records need, in words, and whether some people have it: staff about anyone they see, a customer
   about themselves and their children, and a visitor about nobody. Neither gives a level's name to
   somebody who may not read it.

## Consequences

- Another pack can make its own records needed (a licence, a course done) by declaring `needed`. Bookings
  and the door take it with no change.
- The field is a document, not relations, because it holds records of objects the declaring pack does not
  know. So the host checks the ids and guards the delete, which a relation would do by itself.
- A pack turned off keeps its records, so what needs them still does. A pack left out of the product has
  none, and nothing is asked.

## Note (2026-12-27, stage 175, ADR 2350)

`needs` may name a relation to a record of its own extension that has `needs` too (`via`): an event's
ticket types ask for what the event does. A pack may ask for something of its own that staff do not choose
(`needed.called`): a grading's invitation.

## Amended 2026-12-27: people already known

[ADR 2473](2473-a-need-can-leave-out-people-already-known.md): a need may say a day (`since`). Somebody who had been
here before it doesn't need it.
