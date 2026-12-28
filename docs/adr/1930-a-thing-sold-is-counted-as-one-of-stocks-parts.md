# ADR 1930: A thing sold is counted as one of Stock's parts

Status: accepted, 2026-12-25 (stage 78, step 15's first part). Amends
[ADR 1387](1387-stock-kept-in-several-places.md) decision 4 (a thing sold on an order may now come
off a named place) and says how
[ADR 1130](1130-neutral-identifiers-declared-parts-and-the-stock-pack.md) decision 6 is met.

## Context

Stock is one behaviour with one ledger ([ADR 0680](0680-the-stock-behaviour.md)), but two packs keep a
list with it: Shop counts its variants in one place, and Stock counts its parts at each stock place. A
business with both that sells a tap it also fits has the tap twice. The two numbers never meet:
selling one in the shop leaves the van's count wrong, and a stocktake of the warehouse leaves the shop
selling what is not there.

ADR 1130 said Shop's variants would be counted at Stock's places when both are installed. Built that
way, stocktakes, transfers, minimums and the crew's screens would each have to work on two kinds of
record, and a tap both sold and fitted would still be two records with a number each.

## Decision

1. **A record sold from one place may be counted as a record kept at places.** `stock.countAs` ties a
   shop's variant to a part. There is then one number, the part's. The variant keeps its own price,
   options, pictures and reorder level.
2. **The tie is the variant's counter drawing on the part's**, the pool that capacity already has
   (ADR 0430). `core_capacity.sold_from` marks it, and names the place its sales come off first. An
   order holds on both counters, so two buyers, or a buyer and a van, can never take the same last one.
3. **A sale is written on the part, at places.** It comes off the variant's own place first (the
   shop's shelf), then off whichever place holds most once every line of the order has had its own.
   A buyer is told the total of every place, and a quote adds up the lines counted as one part. A
   sale that needs two places writes a movement for each.
4. **Nothing is counted on a tied variant.** Opening stock and corrections on it are refused with where
   to make them, and the database refuses any other movement written on it.
5. **Tying moves what is there.** What the variant has on hand moves to the part at the place named, as
   a `moved_out` and a `moved_in` in one batch. It is refused while an unpaid order holds any. Several
   variants may be one part.
6. **Untying leaves the count with the part.** The variant starts again at none and takes its own count
   by a correction. It is refused while an unpaid order holds any.
7. **It takes `stock:adjust`**, and an assistant's call waits for a person who holds it, as a
   correction's does.
8. **Reads follow.** `stock.get`, a quote, a list's stock columns and the low-stock check answer with
   the part's numbers. A tied variant is low when the part's total reaches the variant's own level,
   whatever took it there. Its ledger keeps the movements from before; later ones are on the part's.
9. **Neither side strands the other.** A part something is counted as stays out of the Trash, and its
   object cannot stop keeping stock in places. When Stock is dropped for good, a tied variant has its
   own count again, holding only what unpaid orders already had, written on its ledger. When Shop is
   dropped for good, what its unpaid orders held goes back to the part. While Shop is only hidden, a
   tie can still be ended, and an order paid then still takes its units off the part.

## What stays apart, and why

- **The variant and the part.** One is sold: a price, a size, a picture, a page. The other is kept and
  used: a unit, a code, places. Many parts are never sold, and a shop with one shelf needs no places.
- **Shop alone.** It counts in one place, as before. Neither pack requires the other, and neither names
  the other: the host joins any record sold from one place to any kept at places.
- **The two `stockroom` roles.** Shop's reads items and variants. Stock's moves and counts parts. Joining
  them would change what a role already given to someone allows.
- **Shop's stock view.** It lists what is sold, with prices and reorder levels. Tied, its numbers are the
  part's.

## Stored data and going back

Migration 2090 adds one empty column and two checks. No record moves by itself: a tie is made one at a
time by a person, so a host that ties nothing is unchanged, and no product today has both packs.

The migration is marked breaking, so the deploy stops the old release before it applies it, and a
fleet refuses to roll back across it (stage 70). The column and the checks harm nothing by themselves. A
tie does: a release before this one writes a sale on the variant itself, which the database refuses, so
an order paid for a tied variant could not be completed. A fix goes forward. If the code must go back,
untie everything first; the migration can stay. Untying does not move the count back: the variant's
number is then set with a correction and the part's taken down by one. Movements are never removed.

A tied variant's list columns come from its object's view, which is made again when its pack is
installed again. A pack is installed again when its code has changed, so Shop's and Stock's change in
the same release as this. Reverting both makes the old views again.

## Not built here

- **A screen to tie a variant to a part.** It needs a drawing the owner agrees. Until then it is an
  operation, for the assistant, an import or a developer.
- **Purchase orders, receipts, and moving the suppliers' fields to Stock** (the rest of step 15).
- **Taking goods back onto a tied variant by a record's move** (`stockMoves`). It is refused; put them back
  on the part.

## Considered

- **Counting variants at Stock's places** (ADR 1130's wording): two lists still, and every Stock screen
  over two kinds of record.
- **One object for both.** Every part would carry prices and pages, or every shop would carry places, and
  existing records would have to move between packs, which nobody has built.
- **Copying each movement to the other record.** Two numbers kept equal by code, where a missed copy
  oversells.

## Note, 2026-12-26 (stage 185)

`stock.count` with `at` makes the part and its places itself for a business with several locations
([ADR 2452](2452-each-location-has-its-own-stock.md)).
