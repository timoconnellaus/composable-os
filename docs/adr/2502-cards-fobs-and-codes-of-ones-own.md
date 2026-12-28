# ADR 2502: Cards, fobs and codes of one's own

Status: accepted, 2026-12-26 (stage 190). Builds on
[ADR 0783](0783-a-persons-code-the-rotating-app-code-cards-and-the-pin.md) and
[ADR 2292](2292-one-door-code.md).

## Decision

1. **A key is a person's** (`core_door_key`): a card or fob, or a code. A person has any number of cards and
   one code. It opens what its person may open and nothing else, so it needs no rules of its own.
2. **The number is kept by the connection only,** sealed. The host's database has a keyed hash, so a number
   is never two people's, and a card's last four characters, or half of a shorter number. A check-in card's code (ADR 0783) is
   another thing: its number isn't kept at all, so it can't be sent to a door.
3. **A code is made by the host:** six figures, none easy to guess. Its person sees it in the app when they
   may come in. It is kept encrypted under the host's own secret for that, and staff can stop it but never
   read it.
4. **Lost means stopped at once.** The number is dropped at the lock company in the same call, before the
   next minute. If it can't be reached the key is stopped here and staff are told the door hasn't heard.
5. **A new card may stop the old one.** Staff choose as they give it out.
6. **The price** is the first or the next, by how many cards the person has been given. It is an amount for
   their next payment, as any other (ADR 2201), and staff may leave it off.

7. **A key whose number the connection doesn't have** opens nothing. The host marks it
   (`core_door_key.missing_at`), staff see it on the person's page and admins are told. A code is made anew
   when its person next opens it.
8. **Where it is given.** A card or code can be had by anyone when their home location's doors take one, or
   when another location's do. What it opens is still asked for each door.

## Consequences

- A code of six figures is as safe as the keypad that takes it: a company whose keypad doesn't slow
  guessing is not one to use codes with.
- Giving a card out needs the lock company to answer.
