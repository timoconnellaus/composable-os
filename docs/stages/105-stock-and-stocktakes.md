# Stage 105: Stock and stocktakes

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Stock, Stock
movement, Stock move, Stock pack and stock place), ADRs
[0680](../adr/0680-the-stock-behaviour.md) (the stock behaviour),
[0681](../adr/0681-stock-moves-a-record-s-state-moves-stock.md) (a record's state moves stock) and
[1130](../adr/1130-neutral-identifiers-declared-parts-and-the-stock-pack.md) (decision 6, the
Stock pack); stage [37](37-shop.md) step 14 and stage [78](78-general-packs.md) steps 14 to 16;
[stage 104](104-tradies-first-version.md), "First customer live"; the mock-ups in
`.kim/mockups/trade/crew-app-storeperson-stocktake/` (the phone) and
`.kim/mockups/trade/stocktakes/` (the office); code: `packages/core/src/stock/`,
`packages/sdk/src/stock.ts`, `packs/shop/`, `packs/equipment/`.

Status: **spec written on the owner's order of 2026-12-22 (8:18 pm): "write a short spec … then
build it as its own pack that any product can use, on its own branch, and get a fresh security
review."** He has not read this text. What it leaves open is decided while building and recorded
under "Decided while building".

## Goal

A business that keeps parts counts them. It says what its parts are and where they are kept (a
warehouse, each van), records what each place holds, and runs a stocktake of a place: someone
counts each part on a phone, the differences from what was recorded are shown, and finishing sets
that place's stock to what was counted. This is the second thing the first customer needs
(stage 104). The pack is general: nothing in it knows a trade.

## Checked against the code

1. **The host already keeps stock, in one place.** An object that declares `stock` has a ledger
   nobody edits (`core_stock_movement`), an on-hand number the database guards, opening stock and
   corrections (`stock.opening`, `stock.adjust`), and reads (`stock.get`, `stock.movements`).
   Every ledger row has a `place` column, and every row is written with the one default place.
2. **A count is already a behaviour.** `stockMoves` with `move: "set"` makes a count line set on
   hand to what was counted when its count is applied (ADR 0681). It sets the one place.
3. **Stock in several places was designed and never built** (stage 37 step 14, waiting for "a
   trades client who needs it"). This stage is that client. It is platform work and comes first.
4. **Shop cannot be the home.** `shop.variant` is the only stocked object today and it is
   something sold to a customer, with a price and a shop page. Shop's purchase orders, receipts
   and counts (its step 6) were never built, and ADR 1130 moved them to Stock.
5. **Equipment is not stock.** It holds single things a business looks after (a ladder, a tester,
   a vehicle), each with a keeper, a location and checks. Nothing in it is counted. A van is an
   Equipment item and also a stock place; the two are joined by name only in this stage.
6. **No Stock pack exists.** Its screens were drawn (`apps/screens/waiting/stock/`) and wait for
   it.
7. **Nothing keeps a write on the phone while there is no signal.** The client calls the host and
   shows the refusal.

## The pack

`packs/stockkeeping`, `tier: "general"`, requiring no other pack (ADR 1130 decision 6). People read
"Stock"; the id is `stockkeeping` because the host keeps `stock` for its own permission (see
"Decided while building").

| Object | What it is | Fields that matter |
| --- | --- | --- |
| `stockkeeping.place` | Where stock is kept: the warehouse, a van, a second site | name; kind (warehouse, vehicle, other); in use |
| `stockkeeping.holder` | A staff account that holds a place (a tradie and their van); a place has any number | place; person |
| `stockkeeping.part` | Something kept and used, never sold here. Declares `stock`, counted at each place | name; code; unit ("Lengths", "Rolls", "Boxes of 50"); notes |
| `stockkeeping.stocktake` | One count of one place | place; state (counting, finished); started by and when; finished by and when |
| `stockkeeping.countline` | One part counted in one stocktake | stocktake; part; counted; counted by and when; the number recorded when it was counted; what moved since; the number the place is set to |

Rules, each a behaviour of the host or a refusal in a tool, never a block's:

- **A place has at most one stocktake not finished.** Starting a second is refused, naming who
  started the first and when.
- **A count is a number of whole units, zero or more.** Counting a part again replaces its count;
  both people are kept as having counted.
- **A part used after it was counted is still right.** The differences are worked out from the
  ledger: a movement at that place after a part's count changes its count by the same amount, and
  the screen says who moved what and when (mock-up "A part used after it was counted").
- **A part nobody counted is left as recorded**, and the stocktake says how many were not counted
  before it is finished.
- **Finishing sets the place's stock to what was counted** (`stockMoves`, `set`, at that place):
  one ledger row for each part that differs, kind `counted`, naming the stocktake. Parts short and
  parts over are listed with "Recorded 6, counted 5".
- **Finishing can be undone for a short while** (U20): the rows are reversed by rows of their own;
  the ledger is never edited.
- **A part found at a place that held none** is counted there like any other (mock-up: "PVC trap
  50 mm, 1 over. Recorded 0, counted 1").

## Who can do what

| Permission | Who has it | What it allows |
| --- | --- | --- |
| writing records | Admins and members | Parts, places and who holds each place (ordinary records) |
| `stock:adjust` (the host's) | Admins, and whoever an admin grants it | Opening stock and corrections, at a place |
| `stockkeeping:count` | The `stockroom` role (ADR 1130: it becomes Stock's), and admins and members | Reading any place's stock; starting a stocktake, entering counts, finishing it and undoing the finish, at any place |
| a place's holder | A staff account named on the place (a tradie and their van) | Reading that place's stock; counting it when a stocktake of it is open. Not starting or finishing one, unless they hold `stockkeeping:count` |

No account in a customer's or the public's audience reads anything of Stock. A fixed-role account
(the storeperson) reads parts and places and no price, person or job.

## Poor signal on site

A stocktake is counted in a shed or the back of a van, so the phone must not lose counts.

- **Opening a stocktake loads everything it needs once:** the place's parts, what is recorded for
  each and the counts already entered. The list is kept on the phone.
- **A count entered with no signal is kept on the phone** and shown as counted, marked "Not sent
  yet". It is sent when the phone has signal again, oldest first.
- **Every count carries its own id and the time it was counted on the phone.** Sending one twice
  changes nothing. Two people counting the same part: the later time wins, whichever arrived
  first.
- **Starting and finishing need signal**, because they change what the place holds and who else
  may count. Without it the phone says so and keeps the counts.
- **A count the host refuses** (the stocktake was finished by someone else, the part was removed)
  stays on the phone with the host's words beside it until the person dismisses it.

Keeping writes on the phone is new to the platform. It is built as a shared piece of the client
(`packages/client`), not inside Stock, and Jobs' on the way, on site and done use it afterwards.

## Not in this stage

Transfers between places and a minimum for each part at each place (added on 2026-12-24 as
step 7, when the owner agreed "Stock below minimum: move stock in"; a van's load list and the
phone's send and receive are still not built); receiving a delivery; purchase orders and
suppliers; a part used on a job coming off the van (stage 78 step
16); Shop's variants counted at Stock's places (stage 78 step 15); writing a difference off or
adding it to a job (the office's "a difference to check" screens); barcodes. Each is drawn or
designed already and none is deleted.

## Suggested build order

1. **Stock in several places, in the host** (L, platform, on `main` first). `stock` and
   `stockMoves` take a place; on hand is kept for each record at each place and the total is their
   sum; `stock.get`, `stock.movements`, `stock.opening` and `stock.adjust` take a place; an object
   that names none keeps the one default place, so Shop is unchanged. Migrations from 1960.
2. **The pack's data and tools** (M). `packs/stockkeeping` with its objects, the permission and
   the `stockroom` role; tools `startStocktake`, `count`, `stocktake` (its lines, what is not
   counted, the differences so far), `finishStocktake`, `undoFinish`, `stockAt` (a place's parts
   and numbers); a test for each rule above, and against the real host.
3. **The office's screens** (M): Stock (parts by place), Stock settings (places, parts, opening
   stock), Stocktakes (not finished, finished, a finished one's differences). From the drawn
   screens in `apps/screens/waiting/stock/`.
4. **The phone's screens** (M): Stocktakes, New stocktake, Counting, Enter a count, Differences,
   Finished. Native blocks, from the mock-ups.
5. **Counts kept on the phone with no signal** (M, shared client piece).
6. **A fresh security review** of the pack and of step 1, by an agent that did not write them,
   before either merges.

## Acceptance criteria

1. A product listing Stock alone installs Stock alone.
2. A part's stock is recorded at two places, and each place's number is its own.
3. A second stocktake of a place with one not finished is refused, naming who started it.
4. A stocktake finished with one part short and one over writes two `counted` rows at that place
   and leaves every other place and part unchanged.
5. A part moved after it was counted and before the stocktake is finished ends at the right
   number.
6. Undoing a finish puts the place back to what was recorded.
7. A place's holder without `stockkeeping:count` cannot start or finish a stocktake, and reads no other
   place.
8. A count sent twice, or out of order, ends as one count: the latest by its own time.
9. A count entered with no signal is sent when signal returns, and the screen says which are not
   sent yet.
10. No customer or public caller reads a part, a place or a stocktake.

## Decided while building

- **Step 1's design (2026-12-22), not built yet.** Read from `packages/core/src/stock/`:
  the total on hand is capacity's counter (`core_capacity`), guarded by the database, and every
  ledger row already names a place (`core_stock_movement.place`, always `default` today).
  1. **A level for each place, kept by the database.** A new table
     `core_stock_level (object_type, record_id, place, on_hand)` with `on_hand >= 0`, moved by a
     trigger on every ledger insert, so no writer of the ledger changes (a sale, a receipt, a
     correction, a count) and no statement budget moves. The migration fills it from the ledger.
     Going below zero at a place is refused by the database with a rule code of its own.
  2. **An object says what its places are:** `stock: { places: "<object>" }`, a record of which
     is a place. An object that says nothing keeps the one `default` place, so Shop is unchanged.
     The host refuses a movement at a place that is not a live record of that object.
  3. **A movement names its place.** `stock.opening` and `stock.adjust` take `place`;
     `stockMoves` takes `place`, a relation on the moving record (or on the record it goes
     `through`) to the place; a `set` sets that place's level, not the total.
  4. **Reads.** `stock.get` answers the total as today and each place's level; `stock.movements`
     takes a place.
  5. The total stays the database's guard for what unpaid orders hold. A sale still takes from
     `default`; selling from a named place is stage 78 step 15's.

- **Step 2's decisions (2026-12-22).**
  1. **The id is `stockkeeping`.** A pack's id is its permissions' namespace, and the host
     reserves the namespace of each of its own permissions; `stock:adjust` is one. The glossary
     keeps "inventory" out. Every word a person reads is still "Stock" (ADR 1130, note of this
     date).
  2. **One permission, not two.** `stock:manage` had nothing to hold: parts and places are
     ordinary records that admins and members write, and opening stock and corrections are the
     host's, for `stock:adjust`. The spec's table above is corrected.
  3. **Holders are records of their own** (`stockkeeping.holder`), since a user field holds one
     account and a place has any number.
  4. **A holder's tools are separate tools** every staff account may call in person (`myPlaces`,
     `myStockAt`, `myStocktake`, `countMine`). A tool cannot ask what its caller may do, only who
     they are, so one tool cannot serve both the permission and the holder.
  5. **Recorded, moved since, set to.** A count keeps what the place held when the part was
     counted, worked out from the ledger and the phone's time, so a count sent late is still
     right. Finishing sets the place to counted plus what moved since, never below nothing.
  6. **Undo is a stocktake of its own.** A finished stocktake cannot leave its state (ADR 0681),
     and a pack's code cannot correct stock. `undoFinish` makes a stocktake that sets each changed
     part back and finishes it, then opens a new one with the same counts. Ten minutes; refused
     when a part has been used since, or another stocktake of the place has started.
  7. **A stocktake counts up to 500 parts**, the most lines the host moves in one batch. A bigger
     place is counted in more than one.
  8. **A new host read, `stock.levels`**: what one place holds, in one statement (ADR 1387, note
     of this date).
  9. **Known and left:** between `finishStocktake` reading the levels and the host's move, a
     movement at the place is not in "moved since" (the window is one tool call). Undo's three
     writes are not one batch; what one that dies halfway leaves is decision 11's.
  10. **A change names the number it was typed over** (the second review). `stock.opening` and
      `stock.adjust` take `expected`, how many the caller last saw at the place: the host refuses
      the change (`stock_changed`, with how many there are now) when that number has moved, now
      and again as the batch commits (ADR 1387, note of this date). The Stock screen sends it
      with every change, so a total typed over 10 after two were used is refused, not saved as
      a wrong number.
  11. **An undo that dies halfway does not hold the place.** Its own stocktake, made and not
      finished, is shown nowhere, finished by nobody and counted in by nobody. The next undo of
      that finish, or the next stocktake started at the place, sends it to Trash (the place's
      stock was never moved by it); one made in the last minute is an undo still running and is
      refused as that. An undo that died after the place went back is completed by the next
      undo: the counts are carried over then. For that, `startStocktake` is a person's act (an
      assistant's call waits for a person), as finishing is.
  12. **Lists read the open stocktakes first.** `stocktakes` reads every one being counted and
      the 200 newest finished; `places` reads the open ones on their own and the last 1000
      finishes newest first. `stockList` answers for 200 places and says when there are more.
  13. **Known and left from the second review:** the Stock screen offers "Change" to someone
      with `stockkeeping:count` and no `stock:adjust`, and the host refuses the save
      (`access.mine` answers for a pack's tools, not a host operation); stock at a place or of a
      part marked not in use is not on the Stock screen; a count written between the finish's
      read and its move is applied and missing from the finish's two numbers (the gap of 9).
  14. **What counts as a refusal of a kept count.** A count leaves the phone only when the host
      took it or judged it and turned it down: the host's own 4xx answer, or a tool's refusal
      (which arrives inside `extension_error`, status 502, with the tool's code in its details:
      `conflict`, `forbidden`, `not_found`, `invalid_input`). A 5xx, a cut-off answer, an
      expired session, a tool that crashed or timed out and a bug all keep the count waiting.
  15. **What the phone keeps is one person's.** An app builds what it gives the screens with
      `createKeptCounts({ storage, owner, count })`; `owner` names the host and the signed-in
      person, and every key is under it, so nobody sends another's counts or reads what the
      host answered another. `forget()` empties the answers kept (for signing out); counts not
      yet sent stay, and go when the same person signs in again. The 40 newest answers are
      kept. The phone's copy of a stocktake is shown only when the read did not reach the
      host: never while it is still reading, never over a refusal, and never after the host
      answered that the place has none open.
  16. **Known and left from the third review:** a count the host refused is said on that
      stocktake's screen only, so someone who never opens it again does not see it.

## Status

- **Step 1** — built — PR #1033 — Stock in several places, in the host (ADR 1387). Built: migration 1960 (`core_stock_level`, a level for each record at each place kept by a trigger on the ledger; a named place refused below nothing; opening stock once at each place); `stock: { places }`; `place` on `stock.opening`, `stock.adjust`, `stock.movements` and in `stock.get`'s answer; `stockMoves.place`, a count setting one place. Tests: `packages/core/test/stock.test.ts`, `packages/core/test/stock-moves.test.ts`. Not built: low-stock notices for a place; selling from a named place

- **Step 2** — built — PR #1033 — The pack's data and tools. Built: `packs/stockkeeping` (places, holders, parts, stocktakes, counts; the `stockroom` role; `stockkeeping:count`); tools `stockAt`, `stocktakes`, `stocktake`, `startStocktake`, `count`, `finishStocktake`, `undoFinish`, `myPlaces`, `myStockAt`, `myStocktake`, `countMine`; the host read `stock.levels`. Tests: `packs/stockkeeping/test/stockkeeping.test.ts`, `apps/runner/test/stockkeeping.test.ts` (the real host: acceptance criteria 1 to 8 and 10). Not built: transfers, receipts and the rest of "Not in this stage"

- **Step 3** — built — PR #1033 — The office's screens. Built: Stock (`stockkeeping-stock`): every part with each place's number and the total, a search, and a part beside the page to record its opening stock at a place or correct it with why (the host's `stock.opening` and `stock.adjust`); Stocktakes (`stockkeeping-stocktakes`): those not finished and finished, "New stocktake" choosing the place, and one stocktake beside the page to count it part by part, find a part the place holds none of, see the differences, finish it and undo the finish; the pack's client (`packs/stockkeeping/client`); the tools `places` and `stockList`; parts, places and holders in a Stock place of the menu as ordinary lists. Run in the app (`apps/app/e2e/stocktakes.spec.ts`: opening stock recorded and corrected, a van counted with one part short and one found, finished, then undone). Not built: Stock settings as drawn (stock places with who holds each on one screen; they are ordinary lists today), minimums, the list beside its item at desk width

- **Step 4** — built — PR #1033 — The phone's screens. Built: the storeperson's (`stockkeeping-native-stocktakes`): the stocktakes not finished and finished, a new one for a place, counting part by part on a keypad, counting a part found by name, the differences, finishing, and a finished one with its undo; a holder's (`stockkeeping-native-my-stock`): the places they hold, what each has in it, and counting it while a stocktake of it is open, with no start, differences or finish; the counting list and keypad they share (`stockkeeping-native-parts`). From the shared phone parts and the mock-ups. Tested by pressing both against the pack's own tools (`packs/stockkeeping/test/native-stocktakes.dom.test.tsx`). Left: nothing has run in a phone app, since no Tradies phone app exists yet; "Not sent yet" is step 5's

- **Step 5** — built — PR #1033 — Counts kept on the phone with no signal. Built: the outbox in the typed client (`createOutbox`, ADR 1388): a write stored on the device at once, sent oldest first when the host can be reached, kept when it cannot, marked with the host's words when it is refused; the pack's use of it (`createKeptCounts`, `withKeptCounts`, the stocktake and the lists as last read kept on the phone); both phone screens take `kept` and then show a count as "Not sent yet", open with no signal, say a refused count with its words until dismissed, and refuse to finish while a count waits. Tests: `packages/client/test/outbox.test.ts`, `packs/stockkeeping/test/kept-counts.test.ts`, `packs/stockkeeping/test/native-stocktakes.dom.test.tsx`. Left: the Tradies phone app that gives the screens `kept` and sends what waits when signal returns; Jobs' on the way, on site and done do not use the outbox yet

- **Step 6** — built — PR #1033 — A fresh security review. Done 2026-12-22 by an agent that wrote none of it, reading steps 1 and 2. Nothing critical or high: who reads and who calls held on every path it traced. Fixed from it: a count's time is never before its stocktake started (a backdated count took the place's history as "moved since"); a count of a place locks the counters first (the total could leave the places' sum when a correction committed mid-batch; fixed by reading, not shown by a two-connection test); a finish is undone once (`unique` on `undoes`); nobody counts in the stocktake that puts a place back; a move that lost its place is refused, not booked at the default place. Left, and recorded above: a movement between the finish's read and its move. A second read, the same day, of what came after (the two screens, `places`, `stockList`, the fixes): nothing critical or high. Fixed from it: the Stock screen worked out a correction from the number it had on screen, so a change made meanwhile saved a wrong number (the host now holds a change to the number it was typed over, decision 10); an undo that died halfway held its place against every stocktake (decision 11); lists dropped open stocktakes behind a long history (decision 12); two undos at once, and a start during an undo, now get the pack's own refusals; the lock's comment says what is true. Left: decision 13. A third read, the same day, of the phone screens and the counts kept with no signal (steps 4 and 5): three high findings, all fixed before merging. A count was dropped as refused when the host had not judged it (a 5xx, a cut-off answer, an expired session), and a tool's real refusal was not recognised (decision 14); a holder's screen offered a stocktake from the phone's copy after the host answered there was none; what the phone kept was not held apart for each person (decision 15). Also fixed: a count entered while others were being sent waited for the next send; storage that could not be read stopped the outbox; a count was drawn as kept before it was stored; a kept count hid a later one the host held and left what finishing would set out of date; a changed count reused its key. Left: decision 16. Tests: the pack's (56), the real host's (13), the host's stock tests, and the journey in the running app

- **Step 7** — built — PR #1132 — Minimums, and transfers between places (ADR 1890), from the drawing the owner agreed on 2026-12-24 (`.kim/mockups/trade/stock/move-stock-in-from-below-minimum.html`). Built: ledger kinds `moved_out` and `moved_in` (migration 2070); the pack's `minimum`, `transfer`, `transferline`, `arrival` and `arrivalline`; tools `setMinimum`, `transfers`, `askTransfer`, `sendTransfer`, `receiveTransfer`, `cancelTransfer`; the stock list answers minimums, what is moving and who holds each place. A transfer moves stock only as it is sent (off the place it leaves) and as it is received (on where it went); more than a place has to give is refused, and so is leaving it below a minimum unless asked for anyway, judged when it is asked for and again as it is sent ("Send anyway" as a tick in Transfers); Undo cancels one not sent, and one already sent is put back only on purpose from Transfers. Screens: Stock has "Below minimum" with "Move stock in" (the place and number suggested, both changeable, "Move anyway" as a tick) and the notice with Undo, and a part's minimum at each place; Transfers (`stockkeeping-transfers`) lists those not received yet and the last that ended, and marks one sent, received or cancelled. Tests: `packs/stockkeeping/test/transfers.test.ts`, `packs/stockkeeping/test/stock-screen.dom.test.tsx`, `apps/runner/test/stockkeeping.test.ts` (the real host). Departs from the drawing: the list below minimum is rows, one for each place a part is short at, as the built Stock list is rows and not the drawn table; places are named as they are written, without "the"; the office can mark a transfer received (the drawings give that to the phone, which is not built). Not built: sending and receiving on the crew's phones, a van's load list and "Vans to restock", a new transfer of several parts made by hand, telling the sender what came short, the office recording that fewer arrived than were sent, the count of open transfers in the menu

- **Step 8** — built — PR #1136 — The owner's correction of 2026-12-24 (a minimum means order more, never don't transfer) and the crew's phone side of moving stock, from the drawing he agreed that day (`.kim/mockups/trade/crew-app-transfer/moving-stock-on-the-phone.html`; ADR 1890, amended). Built: `askTransfer` and `sendTransfer` no longer refuse below a minimum and take no `anyway`, and Stock and Transfers lost the warning and the tick, for every place; a warehouse's row on the list below minimum says how many to order; a place with fewer than were asked for sends what it has and the rest stays asked for as a transfer of its own (`restOf`); tools `myTransfers`, `sendMine`, `receiveMine`, `cancelMine`, `undoSendMine`, `undoReceiveMine` for whoever holds a place, the acts with `stockkeeping:use`; the pack's `unreceive` and `unreceiveline`; the phone's Van stock screen carries the load list (receive with one press, fewer where a part came short), parts to send and what is sent and not received, each with Undo for ten minutes, and Cancel transfer on a sent one (`stockkeeping-native-my-stock`, `moving.tsx`). Tests: `packs/stockkeeping/test/transfers.test.ts`, `packs/stockkeeping/test/native-moving.dom.test.tsx`, `packs/stockkeeping/test/stock-screen.dom.test.tsx`, `apps/runner/test/stockkeeping.test.ts` (the real host). Departs from the drawing: the phone names who asked for and who sent a transfer, not who is to send or receive it (a crew account cannot read the staff list); Undo is a notice on the place's screen, and nothing counts its ten minutes down; the correction is applied to every place, not only a warehouse. Not built: the crew asking the warehouse for parts (drawn, agreed to draw only), sending and receiving kept on the phone with no signal, telling anyone a transfer was asked for or sent, Undo on the office's Transfers screen, and the private crew app has not taken the changed block yet.
- **Step 9** — built — PR #1137 — The crew ask the warehouse for parts from the phone, and cancel their own request, as the owner agreed on 2026-12-24 (the same drawing; ADR 1890, amended, decision 7). Built: tools `partsToAsk` (the parts with what the van and the warehouse hold), `askMine` and `cancelAskMine` (`stockkeeping:use`); `askMine` is never refused for what the warehouse holds, and a place asked for more than it holds counts as below its minimum, so the part shows on the office's list as one to order, without "Move stock in"; `myTransfers` answers `askedByMe`; the phone's van screen has "Ask for parts" (a searched list, a sheet for the number, a notice with Undo, the list kept open) and a person's own request opens from the load list with "Cancel request". Tests: `packs/stockkeeping/test/transfers.test.ts`, `packs/stockkeeping/test/native-moving.dom.test.tsx`, `apps/runner/test/stockkeeping.test.ts` (the real host). Departs from the drawing: "Ask for parts" sits under the load list, not at the foot of the screen, and is quiet while a stocktake of the van is open; with several warehouses the phone asks the first by name. Not built: choosing between several warehouses on the phone, saying that more than 200 parts were cut off, and the private crew app has not taken the changed block yet.
