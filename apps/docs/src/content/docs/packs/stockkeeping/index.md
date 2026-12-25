---
title: "Stock"
description: "Parts, the places that hold them (a warehouse, each van) and stocktakes. Count a place, see what is short or over, and set its stock to what was counted."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Parts, the places that hold them (a warehouse, each van) and stocktakes. Count a place, see what is short or over, and set its stock to what was counted.


## What it is for

Stock is for a business that keeps parts and counts them. It says what its parts are and where they
are kept: a warehouse, each van, a second site. The host records how many of each part each place
holds. A stocktake counts one place: someone enters how many of each part they found, the
differences from what was recorded are shown, and finishing sets that place's stock to what was
counted.

It requires no other pack, and nothing in it knows a trade. Its id is `stockkeeping`.

## Concepts

- **Stock place** (`stockkeeping.place`): where stock is kept, with a name, a kind (warehouse, vehicle
  or other) and whether it is in use.
- **Place holder** (`stockkeeping.holder`): a staff account that holds a place, such as a tradie and
  their van. A place has any number of holders.
- **Part** (`stockkeeping.part`): something kept and used, with a name, a code, what it is counted
  in ("Rolls", "Boxes of 50") and notes. The host keeps how many each place holds. Another pack may
  sell it: a [Shop](/packs/shop/) variant can be counted as a part.
- **Stocktake** (`stockkeeping.stocktake`): one count of one place. It is being counted, then
  finished. It keeps who started and finished it, and when.
- **Count** (`stockkeeping.countline`): one part counted in one stocktake. It keeps what was counted,
  what the place held when the part was counted (recorded), what came on or off the place since
  (moved since), the number the place is set to, and who counted it and when.

## How the pieces fit

- **The numbers are the host's.** A part declares [stock](/reference/behaviours/#stock) kept in
  several places. Every change is a row in a ledger nobody edits, and the database keeps a level
  for each part at each place. Opening stock and a correction are the host's `stock.opening` and
  `stock.adjust`, at a place, for whoever holds `stock:adjust`. The Stock screen sends each with
  the number it was typed over (`expected`), and the host refuses it when that number has moved.
  No tool of the pack writes a number of stock.
- **A thing sold can be counted as a part (ADR 1930).** With Shop installed too, `stock.countAs` ties a
  variant to a part, so there is one number: the part's. A sale comes off the place named for it
  first, then off whichever place holds most, with a `sold` row for each. What an unpaid order
  holds cannot be used, moved or counted away. A part that a variant is counted as cannot go to
  the Trash until that is ended.
- **Finishing is a stock move.** A count declares
  [stockMoves](/reference/behaviours/#stockmoves): when its stocktake becomes finished, the host
  sets the place's level of each counted part, in the same batch, and writes one `counted` row for
  each part that differs. A stocktake becomes finished only through `finishStocktake` and
  `undoFinish`, which a person calls or approves.
- **One stocktake for a place at a time.** The host refuses a second stocktake of a place while one
  is being counted ([unique](/reference/behaviours/#unique)), and `startStocktake` names who
  started the first and when.
- **A count is never older than its stocktake.** A time before the stocktake started counts as
  when it started.
- **A count is kept once.** Every count carries a key made where it was entered and the time it was
  counted. The same key again changes nothing. Of two counts of one part, the later by its own time
  is kept, whichever arrived first. A phone's clock that is ahead counts as now.
- **A part used after it was counted ends right.** Recorded is what the place held when the part
  was counted. What the place holds now, less recorded, is what moved since, and the place is set
  to counted plus moved. `finishStocktake` works this out again just before it moves the
  stocktake.
- **A part nobody counted is left as recorded.** A stocktake lists the parts its place holds that
  have no count.
- **A finish can be undone for ten minutes.** `undoFinish` makes a stocktake of its own that sets
  each changed part back and finishes it, so the ledger gains rows and loses none. Then it opens a
  new stocktake of the place with the same counts to carry on from. It is refused when a part has
  been used since and the place cannot go back, or when another stocktake of the place has
  started.
- **Who does what.** Parts, places and holders are ordinary records: admins and members write
  them. `stockkeeping:count` (every admin and member, and the **Stockroom** role) starts a stocktake,
  counts, finishes and undoes a finish, at any place. A place's holder reads that place's stock and
  counts it while a stocktake of it is open, through tools every staff account may call, which
  answer only for a place the caller holds. A holder neither starts nor finishes a stocktake.
  With `stockkeeping:use` a holder takes a part off their place as they use it (`useMine`) and
  puts back one taken by mistake within ten minutes (`putBackMine`); the host moves the stock as
  the use is made, and refuses more than the place has (ADR 1810). Admins and members hold that
  permission, and an admin ticks it for an account with another pack's role, such as a tradie.
  Nothing is open to a customer or the public.

- **A minimum is the fewest of a part a place should hold.** `setMinimum` keeps one for a part at
  a place; 0 clears it. A place is below minimum when it holds fewer, or will once what is asked
  to leave it has left. The stock list answers each part's minimums and what is moving at each
  place.
- **A transfer is asked for, then sent, then received (ADR 1890).** Asking moves no stock.
  `sendTransfer` takes the parts off the place they leave, and `receiveTransfer` adds what arrived
  to the place they were going to, each as a [stock move](/reference/behaviours/#stock) the host
  makes, with ledger rows of the kinds `moved_out` and `moved_in`. In between the parts are in
  neither place. What arrived can be fewer than was sent, part by part.
- **A transfer never asks for more than there is, and a minimum never holds one up.**
  `askTransfer` refuses more than the place has to give, counting what is already asked to leave
  it. A transfer that leaves the place below a part's minimum goes all the same: the place then
  shows in the list of stock below minimum, to move stock into or, for a warehouse, to order.
- **A place sends what it has.** When a place holds fewer of a part than were asked for by the
  time it sends, what it has goes and the rest stays asked for, as a transfer of its own
  (`restOf`). Only a place with none of any part is refused.
- **The holder of a place sends and receives on the phone.** `myTransfers` lists what leaves or
  comes to the places a person holds. `sendMine`, `receiveMine` and `cancelMine` are the same
  moves as the office's, held to those places, for an account with `stockkeeping:use`.
  `undoSendMine` and `undoReceiveMine` take a send or a receipt back within ten minutes, for
  whoever made it, by ledger rows of their own.
- **The holder of a van asks the warehouse for parts.** `partsToAsk` lists the parts with what
  the van holds and what the warehouse holds. `askMine` asks, and is never refused for what the
  warehouse holds: it sends what it has, and the part shows for the office as one to order.
  `cancelAskMine` cancels a person's own request until it is sent.
- **Taking a transfer back.** `cancelTransfer` cancels one that has not been sent: nothing had
  moved. One already sent is refused unless `putBack` is given, which adds every part back to the
  place it came from. One already received is refused: the parts go back by a transfer the other
  way.

## Main flows

1. **Set up.** An admin adds the places and the parts, names who holds each van, and records each
   part's opening stock at each place on the Stock screen (the host's `stock.opening`).
2. **Count a place.** The storeperson calls `startStocktake` for the van. They, or the van's
   holder, enter a count for each part with `count` or `countMine`. `stocktake` shows what is
   counted, what is short, what is over and what nobody has counted.
3. **Finish.** `finishStocktake` sets the van's stock to what was counted. The ledger shows one
   `counted` row for each part that differed, naming the stocktake.
4. **Undo.** Within ten minutes `undoFinish` puts the van back and opens a new stocktake with the
   same counts.
5. **Read a place.** `stockAt` lists what a place holds; with `search` it finds a part the place
   holds none of. A holder uses `myPlaces` and `myStockAt`.
6. **Move stock in.** The office sets a part's minimum at each place. On the Stock screen "Below
   minimum" lists each part a place is short of, with "Move stock in": the place that can spare
   most and how many are suggested, and both can be changed. "Ask for transfer" makes the
   transfer, with Undo. On the Transfers screen the office marks it sent, then received.

## What is built

The twelve objects (a part used, a part put back, a minimum, a transfer and its arrival among
them), the Stockroom role and thirty tools: `places`, `stockList`, `stockAt`, `stocktakes`,
`stocktake`, `startStocktake`, `count`, `finishStocktake`, `undoFinish`, `myPlaces`, `myStockAt`,
`myStocktake`, `countMine`, `useMine`, `putBackMine`, `setMinimum`, `transfers`, `askTransfer`,
`sendTransfer`, `receiveTransfer`, `cancelTransfer`, `myTransfers`, `sendMine`, `undoSendMine`,
`receiveMine`, `undoReceiveMine`, `cancelMine`, `partsToAsk`, `askMine` and `cancelAskMine`. On the phone, `stockkeeping-native-use-part` is the list of a van's parts to
use one from, with search and Undo. A stocktake counts up to 500 parts. Tests run the tools against the SDK's test
host (`packs/stockkeeping/test/`) and against the real host with Postgres
(`apps/runner/test/stockkeeping.test.ts`).

Three screens for the office. **Stock** lists every part with how many each place holds and the
total, finds a part by name, and opens a part beside the page to record its opening stock at a
place, correct it with why, or set its minimum there. Its "Below minimum" list has "Move stock
in" for each part a place is short of. **Transfers** shows the transfers not received yet and the
last that ended, and one opened beside the page to mark it sent, mark it received or cancel it.
**Stocktakes** shows the stocktakes not finished and finished, "New
stocktake" choosing the place, and one stocktake opened beside the page to count each part, see
the differences, finish it and undo the finish. Parts, stock places and place holders are lists in
the Stock place of the menu.

Two screens for a phone app. **Stocktakes** (`stockkeeping-native-stocktakes`) is the
storeperson's: the list, a new stocktake for a place, each part counted on a keypad, the
differences, finishing and the finish's undo. **My stock** (`stockkeeping-native-my-stock`) is a
place holder's: what their van has in it, counting it while a stocktake of it is open, its load
list to receive, the parts it is asked to send, and asking the warehouse for parts. Given
somewhere to keep them (`kept`, from `createKeptCounts`, one for each signed-in person), both keep counts on
the phone when there is no signal, mark each "Not sent yet" and send them when the host can be
reached; starting and finishing need signal. No phone app runs them yet.


## Reference

Generated from the code:

- [Data model](/packs/stockkeeping/data-model/)
- [Operations and tools](/packs/stockkeeping/tools/)
- [Permissions and roles](/packs/stockkeeping/permissions/)
- [Screens](/packs/stockkeeping/screens/)
- [Messages](/packs/stockkeeping/messages/)
- [Settings](/packs/stockkeeping/settings/)
- [Decisions](/packs/stockkeeping/decisions/)

The specification is stage 105's, [105-stock-and-stocktakes.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/105-stock-and-stocktakes.md).

This page is [stockkeeping/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/stockkeeping/docs/overview.md), written by hand beside the code.
