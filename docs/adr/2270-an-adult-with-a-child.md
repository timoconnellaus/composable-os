# ADR 2270: An adult with a child, checked wherever someone books

Status: accepted (owner, 2026-12-25, with the gym app plan;
[stage 167](../stages/167-an-adult-with-a-child.md)). Builds on ADRs
[2041](2041-ages-checked-wherever-someone-books-or-buys.md) (ages at two seams, "Book anyway"),
[0540](0540-the-family-link.md) (the family link) and
[2060](2060-one-place-that-says-whether-a-person-may-book.md) (holds).

## Context

Twenty-eight of the gyms read for the plan have a rule like "under 13, an adult must be with them".
Ages alone can only let a child in or keep a child out.

## Decision

1. **The rule sits beside ages.** An object with `ages` may name `adult: { under, most, place }`, three
   of its own fields: the age, how many children one adult brings, and whether the adult needs a place.
   `ages.tick` names a fourth, the business's own words to tick. An empty field follows the
   business's setting; an age of 0 is no rule.
2. **A record says who comes** (`agesOf.adult`): somebody on file (`with`) or a name (`name`). For
   somebody on file the host writes the first name itself.
3. **Whom a customer may name on file** is themselves or another adult linked to that child. Anyone else
   is not found, as if they were not there. Staff may name anybody.
4. **The adult is 18 or over on the day**, the age at which nobody is a child (ADR 2040). It is not the
   signing age, which a business may lower to 16. Somebody with no date of birth is taken to be an
   adult, as everywhere else. An adult who needs a place takes part, so a hold on them stops it; one who
   just stays is not asked.
5. **The host asks right after ages**, at the same seam, so the web, an app, the desk, a waitlist, a
   weekly booking and an AI get one answer. The refusals: `adult_needed`, `adult_is_child`,
   `adult_full`, `adult_place` and `tick_needed`. Each carries what a screen needs to ask next: the
   child's first name, who can come, and the words to tick.
6. **Children are counted for each adult and each class.** Somebody not on file is counted by name
   for each person who booked. The count is held at commit by the guard of ADR 2131, so two bookings
   at one moment cannot both be the last.
7. **It is the child's age on the day of the class.** From the birthday on nobody is asked.
8. **Staff may book anyway** past any of them but one: a child is never the adult for a child.
9. **The door asks again** (ADR 2291): somebody booked in with a named adult on file gets in once that
   adult is in (`with_adult`). A name alone is for staff to see on the list, since nobody can tell who
   checked in.
10. **Three rules by age are three settings on one class**: nobody under `ages.from`, an adult under
    `adult.under`, and a signature under the signing age (ADR 2232). There is no list of lines to edit.

## Consequences

- A business that sets nothing is as it was, and nobody is asked for a date of birth who was not before.
- With the rule on, somebody whose date of birth isn't held is asked for it once when they book.
- Bookings made before the rule was set stand, and the door lets them in.
- A child's class list and calendar name the adult by first name. The calendar link a phone follows
  doesn't: anyone with the link can read it.
- One to ones have no such rule: the coach is with them.

## Proof

`packages/core/test/ages-adult.test.ts` (the rule, the count, the door) and
`apps/runner/test/bookings-adults.test.ts` (the shipped packs, every way in).

**Amended 2026-12-27** (stage 183): what is booked by name on an order asks this too
(`orders/adults.ts`, ADR 2433). Nobody picks the adult there: whoever is coming on the booking is counted.
