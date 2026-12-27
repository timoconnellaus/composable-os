# Stage 167: An adult with a child

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md); ADRs
[2041](../adr/2041-ages-checked-wherever-someone-books-or-buys.md) (ages),
[0540](../adr/0540-the-family-link.md) and [2231](../adr/2231-a-parent-buys-and-the-child-holds.md)
(families), [2291](../adr/2291-may-they-come-in-now.md) (the door), and this stage's
[2270](../adr/2270-an-adult-with-a-child.md),
[2271](../adr/2271-the-adults-place-is-made-with-the-childs.md) and
[2272](../adr/2272-words-to-tick-and-people-who-watch.md); the skills `product-gym` and
`write-extension`; the drawings `.kim/mockups/gym/plans/gym.html` (`?s=types`, `?s=ages`),
`.kim/mockups/gym/plans/member.html` (`?s=book&leo=1`) and `.kim/mockups/gym/classes/` ("who-ava").
Code: `packages/core/src/ages/adults.ts`, `packages/sdk/src/ages.ts`, `packs/bookings/adults.ts`.

Status: **spec agreed (owner, 2026-12-25)**. Piece 27 of the gym app plan
([#1178](https://github.com/timoconnellaus/composable-os/issues/1178)). Progress is in the Status
section.

## Goal

"Under 13 an adult must be with them", for the business, a class type or a room. A child who books
alone is stopped, by name, and asked which adult is coming. Staff see who came with whom.

A business that changes no setting is as it was.

## What it builds

1. **The rule**: an age, how many children one adult brings, and whether the adult needs a place. Set
   for the business, and for a class type or a room that differs.
2. **"Which adult is coming?"** wherever a child under the age is booked: Me, another adult linked to the
   child, or someone else by name.
3. **Two places or none** where the adult needs one. Cancelling the adult's asks about the child's.
4. **As many children as one adult can bring**, counted over that class.
5. **"Leo, with Priya"** on the class list, on the web and on the phone.
6. **The door**: a child under the age gets in once their adult is in.
7. **People who only watch**: a yes or no and a line of words on the class.
8. **A tick when booking**: the business's own words (Toilet trained).

## The settings

| Setting | Where | Choices | Starts as |
| --- | --- | --- | --- |
| Under [age] an adult must be with them | Ages and families, a class type, a room | an age, or no age | no age |
| One adult can bring up to | the same | a number, or any number | 2 |
| The adult | the same | needs a place too, just stays | just stays |
| A tick when booking | a class type's Details, a room | the business's words | none |
| People can come to watch | a class type's Details | on, off, with a line of words | off |

## Acceptance criteria

1. A 12 year old's booking with no adult is refused by every way in: the website, the app, the desk, a
   walk-in, the waiting list, a move, a class every week, a paid class, a room.
2. With an adult it makes one place, or two linked ones where the adult needs theirs.
3. With one place left, a child and an adult who needs a place get neither, and are told.
4. At 13 the rule stops for classes on or after the birthday.
5. A third child with one adult is refused where the most is 2: "One adult can bring 2. You've booked 2."
6. One class type can turn away under 13, want an adult at 13 to 15 and a parent's signature at 16 and 17.
7. A child is never the adult for a child, whoever books.
8. Nobody finds out who else is on file by trying to name them.

9. An adult who needs a place is asked what a booking of their own would be: what the class needs, a
   hold, their gear.
10. A child's late cancel with the adult's is one fee, said first.

## Not here

Staff numbers for children (piece 33), free entry for the adult, and height and weight.

## Decided by this spec, open to override

- **Another parent books their own place first**, where the adult needs one. Their pass pays, so nobody
  else spends it.
- **No waiting list for a child whose adult needs a place and has none.**
- **Everybody who books ticks the words**, adults too.
- **Changing who comes** is on the booking's page in the phone app. The website and staff have no screen
  for it: they cancel and book again.
- **A one to one has no such rule.** The coach is with them.
- **Three rules by age are three settings**, not a list of lines: the ages it is for, the adult's age and
  the signing age.

## Suggested build order

1. The host: the rule, the adult's place and the door.
2. Bookings: the fields, tools and rooms.
3. The screens: member, staff and settings.

## Status

Numbers used: ADRs 2270 to 2272. No migration.

- **Step 1** — built — PR #1361 — The host: `ages.adult`, `agesOf.adult`, the tick, the adult's place in
  the child's batch, and the door

- **Step 2** — built — PR #1361 — Bookings: class types, rooms, weekly bookings, paid classes, who comes
  and changing it

- **Step 3** — built — PR #1361 — The website, the phone app, the desk, the class lists, the calendar,
  and the settings of the business, a class type and a room; the adult's own gear, asked after the child's
