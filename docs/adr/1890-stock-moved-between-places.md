# ADR 1890: Stock moved between places: a transfer is sent, then received

Status: accepted, 2026-12-24 (built with stage 105, from the drawing the owner agreed on
2026-12-24: "Stock below minimum: move stock in"). Adds to
[ADR 0681](0681-stock-moves-a-record-s-state-moves-stock.md) (a record's state moves stock),
[ADR 1387](1387-stock-kept-in-several-places.md) (stock in several places) and
[ADR 1130](1130-neutral-identifiers-declared-parts-and-the-stock-pack.md) decision 6 (the Stock pack).

## Context

The list of parts below minimum showed what was short and nothing could be done from it. The owner
asked to move stock in from that list, from a place that has enough, using transfers and not a
second way of moving stock. Transfers and minimums were drawn and neither was built.

Moving stock between two places is two changes to two numbers, by two people at two times: the
person who loads it and the person who gets it. If one write changed both numbers the stock list
would be wrong for as long as the parts are on the road, and wrong for good when something does
not arrive.

## Decision

1. **A transfer is asked for, then sent, then received.** Asking moves no stock. Sending takes the
   parts off the place they leave. Receiving adds what arrived to the place they were going to. In
   between they are in neither place. The Stock pack holds this (`packs/stockkeeping/transfers.ts`):
   a `transfer` with its `transferline`s, and an `arrival` with its `arrivalline`s.
2. **The host moves the stock, by `stockMoves`.** A transfer's lines remove at the place it leaves
   as the transfer becomes `sent`. An arrival's lines add at its place as the arrival becomes
   `arrived`. Both moves are made only by the pack's tools, which are a person's act
   (`personApproves`): an assistant's call waits for a person, and no record write sends or
   receives. A place cannot give more than it holds: the host refuses the send in its own batch.
3. **Two ledger kinds of their own:** `moved_out` (a remove) and `moved_in` (an add), migration
   2070. A move between a business's own places is never read as stock used, written off, bought
   in or returned by a customer.
4. **A sent transfer ends once.** One arrival for a transfer, either `received` where it was going
   or `returned` where it came from. What is received can be fewer than was sent, part by part: the
   rest is in neither place, and the office corrects the stock where it turns up.
5. **Taking one back.**
   - Asked for and not sent: `cancelTransfer` cancels it. Nothing had moved. This is what Undo on
     the notice does.
   - Sent and not received: `cancelTransfer` refuses (`already_sent`), naming who sent it. Undo
     says so and tells the office to cancel it in Transfers. There, cancelling asks first, then
     puts every part back where it came from (`putBack`, an arrival of the kind `returned`). It is
     a separate, deliberate step because the parts have physically left: only the person who knows
     they are back should put them back in the count.
   - Received: refused (`already_received`). The parts go back by a transfer the other way.
6. **A minimum is the pack's:** the fewest of one part one place should hold (`minimum`, one for a
   part at a place, set by `setMinimum`). A place is below minimum when it holds fewer, or will
   once what is asked to leave it has left. It is not the host's reorder level
   ([ADR 0680](0680-the-stock-behaviour.md)), which is one number for a record and sends a notice.
7. **A transfer never quietly leaves a place short.** `askTransfer` refuses more than the place has
   to give, counting what is already asked to leave it (`not_enough`). It refuses a transfer that
   leaves the place below a part's minimum (`below_minimum`) unless it is asked for `anyway`, which
   the screen sends only when "Move anyway" is ticked. The transfer keeps that it was. The
   minimum is judged again as the transfer is sent, because the place may hold fewer by then:
   `sendTransfer` refuses (`below_minimum`) unless the transfer was asked for anyway or the send
   says `anyway`, which the Transfers screen sends only when "Send anyway" is ticked.
8. **The suggestion is the screen's, the rule is the tool's.** "Move stock in" suggests the place
   that can spare most and as many as the short place needs or the other can spare, whichever is
   fewer (`packs/stockkeeping/minimums.ts`, shared by the tools and the screens). Both can be
   changed. The tool judges what is sent with its own read of the stock.

## Consequences

- The stock list answers each part's minimums and what is moving at each place, so a place with
  enough already on its way is not offered a second transfer.
- A transfer asked for twice (a press sent again) is one transfer (`requestId`). A transfer left
  without its parts by a call that died is in no list and cannot be sent; asking again with the
  same key finishes it. A key asks only for the parts and numbers it was made for: used again with
  others, it is refused, so no transfer holds lines that were never judged.
- An arrival left half made by a call that died moved nothing. The next receive or put-back takes
  it over after a minute. Until then another call is refused (`ending`). Each call marks the
  arrival it makes or takes over as its own and checks that just before the move, so two calls
  never mix their numbers.
- How a transfer ended is written on the transfer too (`outcome`). Once written, the transfer
  stays ended whatever becomes of its arrival's record: nothing arrives twice. A transfer whose
  arrival was made and whose outcome was never written is still shown as ended, and the next call
  on it writes the outcome.
- A place no longer in use neither gives nor gets a transfer (`not_in_use`).
- Not built here: sending and receiving from the crew's phones (drawn in
  `.kim/mockups/trade/crew-app-transfer/`), a van's load list and "Vans to restock", a new
  transfer of several parts made by hand, telling the sender what came short, the office
  recording that fewer arrived than were sent (the tool takes it; the Transfers screen receives a
  transfer in full), and a count of open transfers in the menu. Until the phone screens are built the office marks a transfer sent and
  received on the Transfers screen.

## Amended 2026-12-24: a minimum never holds a transfer up, a place sends what it has, and the holder's phone

The owner's correction on the crew stock drawing: "The point of the warehouse is to stock the
vans. When it drops below that means order more not don't transfer." Decision 7 is replaced, and
the phone side that was not built is.

1. **A minimum holds nothing up.** `askTransfer` and `sendTransfer` no longer refuse
   `below_minimum` and take no `anyway`; the two screens lost their warning and tick. This holds
   for every place, not only a warehouse: a van that falls below a minimum shows on the list of
   stock below minimum like any other. `askTransfer` still refuses more than the place has to give
   (`not_enough`). A transfer keeps whether its send left the place below a minimum
   (`belowMinimum`, written as it is sent).
2. **Below minimum means move in or order.** The list of stock below minimum says how many to
   order on a warehouse's row ("3 to order": what it needs to reach its minimum, counting what is
   on its way). It is a list only; ordering from a supplier is not built.
3. **A place sends what it has.** When the place holds fewer of a part than were asked for as it
   sends, what it has goes and the rest becomes a transfer of its own, still asked for, by the
   same person at the same time (`restOf`). A part it has none of goes wholly to the rest. Only a
   place with none of any part is refused (`not_enough`). The rest is made where no list shows it
   (`ready` false) before the send and shown after, and each line keeps what was first asked for
   (`asked`), so a send that died halfway is worked out again from the same numbers.
4. **Whoever holds a place moves its stock on the phone.** `myTransfers` (any staff account, in
   person) answers the transfers not ended that leave or come to a place the caller holds, without
   what the other place holds. `sendMine`, `receiveMine` and `cancelMine` (a sent transfer, put
   back) need `stockkeeping:use`, which an admin ticks for a crew account, and refuse a place the
   caller does not hold.
5. **Undo, for ten minutes, by whoever did it.** `undoSendMine` puts the parts back (the arrival
   of the kind `returned`) and asks for the same transfer again as a new one (`again`).
   `undoReceiveMine` takes what arrived off the place again (an `unreceive` and its lines, a
   stock move of the kind `moved_out`), and the arrival lets go of its transfer (`undoneOf`), so
   the transfer reads as sent and can arrive again, in full or short. It is refused when the place
   no longer holds what arrived (`used_since`). Nothing in the ledger is changed: each undo
   writes rows of its own.
6. **One send at a time.** A send first writes a mark of its own on the transfer (`token`,
   `tokenAt`) and goes on only while the mark is its own, so two sends of one transfer cannot both
   make a rest or both take parts; a second is refused (`sending`) for a minute, after which a
   send that died is taken over. An arrival made by an undo says so (`undo`), so an undo called
   again finishes its own work and never reads a cancel or a short receipt as its own. The tools
   that act answer the transfer without what a place the caller does not hold has.
7. **The holder of a van asks the warehouse for parts** (agreed by the owner 2026-12-24).
   `partsToAsk` (any staff account, in person) answers the parts by name with what the caller's
   place holds, what the warehouse holds and what is already asked for: the one read that tells a
   holder what another place has, because it says whether a request is likely to come. `askMine`
   (`stockkeeping:use`) makes the transfer from a warehouse to a place the caller holds. Unlike
   `askTransfer` it is never refused for what the warehouse holds (no `not_enough`): the
   warehouse sends what it has when it has it (decision 3), and a place asked for more than it
   holds counts as below its minimum, whatever its minimum, so the part shows on the office's
   list as one to order. `cancelAskMine` cancels a transfer the caller asked for until it is
   sent (`already_sent` after); `myTransfers` says which are the caller's (`askedByMe`). With
   several warehouses the phone asks the first by name; the tools take `fromId`.
8. Not built: choosing between several warehouses on the phone, sending and receiving kept on the phone with no
   signal, telling anyone a transfer was asked for or sent or what came short, the names of who
   holds the other place on the phone, and Undo for a send or a receipt on the office's screen.

