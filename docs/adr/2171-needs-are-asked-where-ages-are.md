# ADR 2171: Needs are asked where ages are, and nowhere else

Status: accepted, 2026-12-25 (stage 157). Extends
[ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md) and
[ADR 2060](2060-one-place-that-says-whether-a-person-may-book.md) (the order of refusals).

## Context

ADR 2041 found the two moments a rule about a person is asked: a record entering a state, and a purchase
starting. A second rule with its own idea of when to ask would miss a path, or refuse a place already
paid for.

## Decision

1. **One answer to "is this write asking about somebody".** It moved out of the ages into
   `records/entry-asked.ts`, and both rules use it. So needs cover every caller and every path ages do:
   the website, the app, the desk, a waitlist, a class booked every week, a plan, a pass and an AI.
2. **No second declaration on the booking.** A record that declares `agesOf` is asked for the needs of the
   same thing, on the same day. An object that has `ages` and no `needs` is asked for nothing more.
3. **The order of refusals** is: on hold, the object's own windows, ages, needs, agreements, then limits.
4. **The rule is `needs`.** The refusal gives what is needed in words, who it is about and where they get
   what is missing. "Leo is at Yellow belt." is added only for a caller who may read that record. The words
   never say it otherwise.
5. **An age inside a need** counts on the day of the class, as ages do. Somebody who has what is needed is
   never asked for a date of birth. Somebody who hasn't, with no date held, is refused with
   `birth_date_needed`.
6. **Staff may let one person past** with `anyway: { rules: ["needs"] }`, kept on the record. An AI, an
   automation and a member can't.
7. **Nothing already paid for is refused**, and a booking made stays when a skill runs out. The class's
   list says who no longer has it.

**2026-12-26, after stages 163, 166 and 170 reached main.** When something is bought, who can have it
(ADR 2300) is asked after ages and before needs; a parent's signature (ADR 2232) comes after needs and
before agreements. A class booked every week is made by the host, whose own records are not asked, so
`repeat.take` asks ages and needs itself each week. A week refused for one of them is told once, like
nothing left to pay with, and staff see why for as long as it lasts.

## Consequences

- A level ticked a moment ago counts at once: it is read in the booking's own transaction.
- A class, plan or pass that needs nothing costs one more field read, and nobody's level or date of birth.
- A new object that declares `agesOf` gets needs with no work.
