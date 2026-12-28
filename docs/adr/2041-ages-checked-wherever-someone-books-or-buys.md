# ADR 2041: Ages, checked wherever someone books or buys

Status: accepted, 2026-12-25 ([stage 144](../stages/144-ages.md), piece 04 of the gym app plan).
Amended 2026-12-25 (stage 146): `anyway` is `{ rules, reason? }`. `rules` names the refusals staff
were shown; any other rule in the way still refuses, so nobody is let past a rule unseen.
On hold and what one person can book ([ADR
2060](2060-one-place-that-says-whether-a-person-may-book.md)) use the same shape and need a reason.
Builds on ADRs [2040](2040-a-date-of-birth-and-who-is-a-child.md) (the date),
[0404](0404-behaviours-are-the-vocabulary.md) (rules live in the host),
[0505](0505-window-numbers-through-two-relations-and-settings.md) (paths to a class's
own fields) and [0644](0644-enforcement-nobody-pays-or-books-without-what-is-due.md) (the two
seams).

## Decision

1. **Two declarations.** An object that is for some ages declares `ages: { from, to, in }`, three of
   its own fields (`ageFields()` gives them). A record someone is on declares `agesOf`: whose age, of
   what, on which day, on entering which states. Empty ages mean everyone. Ages are whole years, or
   months up to 36.
2. **The host checks at two seams**, beside agreements: a record entering a state
   (`enforceAgesEntry`) and a purchase starting (`enforceAgesPurchase`). So the web, an app, the desk,
   a waitlist, a pack's tool and an AI get the same answer. The order of refusals is: on hold, ages,
   agreements, then booking windows and limits.
3. **The day that counts is the day of the thing.** A class counts its own day in its own time zone,
   so someone who turns 16 the day before books a month ahead. A plan or a pass counts today. It is
   the age of the person who will hold it, never of who pays.
4. **Two refusals**, both `invalid_input`: `ages` says the age and the ages in words, and
   `birth_date_needed` says that no date is held. Each has what a screen needs to say what to do next.
5. **A business's youngest age to join** is the youngest age of everything that gives none of its own.
   A class for ages 6 to 12 stays open to a 6 year old where people join from 14.
6. **Nothing already paid for is refused.** The host's own step is asked only where a person is still
   being told: a place held while they pay, before any money moves, and the next on a waitlist, who
   is passed over with a reason. What a paid order books or gives was asked when the order started.
   Someone brought in by an import is not asked.
7. **A person on the staff may let one person past** ("Book anyway"). The call carries
   `anyway: { reason? }`. It is refused to an AI, an automation and a member. The record keeps which
   rules were passed (`agesOf.anyway`, a read-only field) and the reason, and the audit log keeps the
   call. The same shape is for every later rule staff may let someone past.
   It holds for that person, that thing and that day: when any of them changes on the record, what was
   kept is taken off and the ages are asked again. A walk-in who is not saved yet has nobody to add a
   date to, so staff go ahead anyway or add the person first.
8. **A visitor with no account signs in first** for something with ages: there is no record to keep
   their date on.

## Consequences

- Changing a class's ages does not touch bookings already made.
- `person.agesFit` says which plans or classes fit someone, for a screen that shows only those.
- Rooms, events and ages by location declare the same behaviour when they are built.

## Amended 2026-12-25 (stage 157, ADR 2171)

What a thing needs first (a level, a skill) is asked at the same two seams, right after the ages. Whether
a write is asking about a person at all is one function now, `records/entry-asked.ts`, used by both.
`agesOf` is the declaration for both: a record that has it is asked for the ages and the needs of the same
thing. The order of refusals is: on hold, the object's own windows, ages, needs, agreements, limits.

## Amended 2026-12-25: what happens on the birthday (stage 163, [ADR 2233](2233-a-child-too-old-for-their-plan.md))
Ages were checked when something is bought or booked and never again. A plan whose holder passes its
ages now moves, ends or asks the family, as the plan or the business says.

## Amended 2026-12-26: an adult with a child, and words to tick (stage 167, [ADR 2270](2270-an-adult-with-a-child.md))

`ages` may also name an age under which an adult comes too, and the business's own words to tick
([ADR 2272](2272-words-to-tick-and-people-who-watch.md)). They are asked right after the age, before
agreements, and staff may book anyway past all but a child named as the adult.

## Amended 2026-12-27 (stage 184, [ADR 2442](2442-joining-a-challenge.md))

`agesOf` takes `who: true`: who the thing is for (ADR 2300) is asked with its ages.
