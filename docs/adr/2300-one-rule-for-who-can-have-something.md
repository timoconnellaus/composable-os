# ADR 2300: One rule for who can have something

Status: accepted, 2026-12-25 (stage 170). Builds on
[ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md) (a rule on a record, asked by the host
wherever something is sold) and
[ADR 0693](0693-the-discount-behaviour-codes-automatic-prices-one-deal-limits-held-by-the-database.md).

## Context

A gym sells an intro only to people who have never been, a cheaper plan to students, a drop-in price
to locals. The discount had its own list of who (`anyone`, `members`, `new`, a tag), the intro pass
its own "one per person", and a plan nothing. Each new rule would have been written once for each.

## Decision

1. **`whoCan` is a behaviour** (`packages/sdk/src/who-can.ts`): an object says which of its fields hold
   who it is for. `whoFields()` gives the fields. Plans, a plan's prices, pass types, ticket types and
   offers declare it; a later thing that is sold declares it and writes no check.
2. **What can be ticked, more than one:** new people, coming back (away so many months), locals (a
   list of postcodes), people with proof (any kind, or chosen ones), families, people on a plan (any,
   or chosen ones). Nothing ticked is anyone. Ages stay beside it (ADR 2041).
3. **How ticks combine.** Two questions: have they been here before (new, or coming back), and who are
   they (the rest). Within a question any one tick is enough; both questions and the ages must hold.
   So "New people" with "Student" is new students, and "Student" with "Senior" is either.
4. **New** means never a plan, a pass or a class attended. An object whose records mean someone has been
   here declares `joined`. Something from the shop or an event ticket does not count. **Coming back**
   is someone who has been, has nothing now, and whose last thing ended that many months ago.
5. **One check** (`packages/core/src/who-can/enforce.ts`), right after ages, called where an order or a
   subscription starts, and for a pass staff give or an order staff make. The refusal is
   `who_can`, with a sentence naming what it is and what to do next, and `needs` when something would
   open it: a card to show, one being checked, or a postcode.
6. **Staff may go past it** with "Book anyway" and a reason, as for a hold (ADR 2060). The rule passed
   and the reason are kept. Never a customer, an AI or an automation.
7. **A visitor signs in first** for something with a rule: there is nobody to ask about.
8. **`person.whoFits`** answers for a list of records, for a screen that shows only what is theirs. It
   says what would open one that is not. It never says why someone does not fit.
9. **A price for a group is a price on the plan** with who can have it, not an offer. When it stops being
   theirs they move to the price the business chose, or the plan's usual one.

A postcode is given once by the person, and changed by staff. It is not in views, exports or AI answers.

## Consequences

- Locals by distance ("within 10 km") is not built: the host holds no coordinates for a postcode.
- An offer made before this keeps its older `who` until staff change it. Its editor shows it as a line.
- A plan already bought is not asked again, except where its price stands on the rule (ADR 2302).
- Migration 2500 is marked breaking: the release before it does not know the rule and would sell a
  student price to anyone.

## Amended 2026-12-27: what doesn't count as having joined

A free class, a pass taken free and a pass that came with a plan leave somebody "new"
([ADRs 2470](2470-a-free-first-one-booked-by-the-host.md) and [2471](2471-something-free-taken-by-its-holder.md)).

## Amended 2026-12-27 (stage 184, [ADR 2442](2442-joining-a-challenge.md))

The rule is also asked where no order is: a record that declares `agesOf` with `who: true` is asked it
as somebody is put in, at the same moments as its ages. A challenge is the first.
