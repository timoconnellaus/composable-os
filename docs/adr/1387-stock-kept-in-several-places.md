# ADR 1387: Stock kept in several places

Status: accepted, 2026-12-22 (built as [stage 105](../stages/105-stock-and-stocktakes.md) step 1,
on the owner's order of that day for the first trades customer). Builds what
[stage 37](../stages/37-shop.md) step 14 designed and left for "a trades client who needs it".
Amends ADRs [0680](0680-the-stock-behaviour.md) (the stock behaviour) and
[0681](0681-stock-moves-a-record-s-state-moves-stock.md) (a record's state moves stock). Keeps
[ADR 1130](1130-neutral-identifiers-declared-parts-and-the-stock-pack.md) decision 6 (the Stock
pack is built on this).

## Context

The host keeps how many of a thing there are from a ledger nobody edits, with a total the database
guards. Every ledger row has named a place since it was made, and every row was written at the one
place, `default`. A trade business keeps the same part in a warehouse and in each van and counts
one of them at a time, so a place has to hold a number of its own.

## Decision

1. **A level for each record at each place, kept by the database.** `core_stock_level` is the
   ledger's sum for a record at a place. A trigger on every ledger insert moves it, so a sale, a
   receipt, a correction and a count all keep it without knowing it is there, and no statement
   budget changes. Nothing else may write it. Migration 1960 fills it from the ledger.
2. **A named place cannot give more than it holds.** The trigger refuses it
   (`core_stock_place_short`), whatever the other places hold. The `default` place is left to the
   total's guard, as it was, so nothing changes for stock kept in one place.
3. **The total stays capacity's counter.** It is the sum of the places and still guards what
   unpaid orders hold.
4. **An object says what its places are:** `stock: { places: "<this extension's object>" }`. A
   record of that object is a place. An object that says nothing has the one place. A thing sold
   on an order cannot name places yet: selling from a named place is stage 78 step 15's.
5. **A movement names its place where there are several.** `stock.opening` and `stock.adjust`
   take `place` and refuse one that is not a live record of the places object, a place where the
   object has none, and none where it has some. Opening stock is once at each place.
6. **A record's move names the place by a field** (`stockMoves.place`): a relation to the place
   on the record whose state moves the stock (the stocktake, for each of its count lines). A `set`
   then sets that place's number to what was counted, by the difference from what that place holds
   as the batch commits, and no other place moves.
7. **Reads.** `stock.get` gives staff each place's number beside the total; `stock.movements`
   takes a place.

## Considered

- **Working a place's number out from the ledger on each read.** No table, but nothing could
  refuse a place going below nothing under two writes at once.
- **A counter moved by every writer of the ledger.** Each of the four writers would gain a
  statement and its cost test a number; a writer that forgot would leave the levels wrong.
- **A place as free text.** Anyone who may correct stock could make a place by mistyping one.

## Consequences

- 1960 is the first migration numbered above the baseline, so the schema version the code
  expects is no longer the baseline's: a client's schema is behind until it is migrated.
- A transfer between places is two movements; it is not built here.
- Low-stock notices still watch the total, not a place.

## Note, 2026-12-22 (stage 105 step 2: reading a place)

`stock.levels { object, place, ids?, limit, after? }` answers what one place holds: each record of
the object the place holds any of, with how many, from `core_stock_level` in one statement, 500 a
call at most. Staff only (`records:read`); the place is checked as a movement's is. The Stock pack
reads a van's parts and a stocktake's differences with it, where `stock.get` would be a call for
each part.

## Note, 2026-12-22 (stage 105's second review: a change held to the number it was typed over)

`stock.opening` and `stock.adjust` take an optional `expected`: how many the caller last saw at the
place. Given, the host refuses the change with `stock_changed` and how many there are now when the
place no longer holds that number, and a guard in the write's batch refuses it again if the number
moves before the commit. A screen that asks for a total and sends the difference names the number
it subtracted from, so the arithmetic is held by the host and never rests on a stale read. Without
`expected` both behave as before.

## Note, 2026-12-25 (decision 4: selling from a named place)

A thing sold still names no places of its own. It may be counted as a record that does, and a sale is
then written there, off the place named for it first
([ADR 1930](1930-a-thing-sold-is-counted-as-one-of-stocks-parts.md)).

## Note, 2026-12-26 (stage 185)

A place may be at a location, and a sale made there comes off it first
([ADR 2452](2452-each-location-has-its-own-stock.md)).
