# ADR 2311: A place is held while it is paid for in the app, and only one payment is open at a time

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 171 step 1). Amends ADR
[0560](0560-a-paid-line-moves-a-record-that-exists.md) and adds to ADR
[0429](0429-payments-gatekeeper-verified-events-and-refunds.md).

## Context

A drop-in already holds its place while it is paid for on the website (ADR 0560). In the app the
same is wanted for a room and a one to one, for a shorter time, and more can go wrong: the app is closed
on the payment page, the signal goes, the bank answers after the time is up, or somebody pays twice from
two phones.

## Decision

1. **A room booking and a one to one can be held** as a class booking can (`pending`, made by the host
   alone). A held one takes the room and the coach like a booked one, so nobody else gets the time.
2. **The gym says for how long** (`moves.hold`, the setting `payHoldMinutes`): 10 minutes to start, from 5
   to 60. A drop-in paid for on the website keeps its 15.
3. **One payment is open for an order at a time.** Opening another closes the one before at the provider
   first. If that one turns out to have been paid, nothing new is opened.
4. **A place goes back only once nothing can be paid for it.** When the time is up the open page is closed
   at the provider, then the place is given back. A page that was paid just before is waited for.
5. **We wait 30 minutes at most.** After that the place goes back whatever the provider says. A payment
   that arrives later is a late one: it books nothing and its refund waits for a person, as today.
6. **Picking another time gives up the first**, and so does going back from the pay page. One whose
   payment is on its way is not given up.
7. **The desk leaves a card's payment alone.** It cannot mark a booking paid by card as paid or unpaid,
   and cancelling one says the refund waits for approval, not to give the money back at the desk. While
   somebody is paying, the desk is told who and until when, and moves, cancels or blocks nothing in it.
8. **A paid booking that is moved keeps its order**, so cancelling the new time in time refunds it once.
   A person still approves every refund. The buyer of a class is refused one that costs more now (ADR
   2262); a room or a one to one keeps what was paid, as the pack's own move does.
9. **The card pays for one booking, never for a repeat.** The weeks after one paid for by card are set
   once it is paid, and are the host's own bookings, which open no payment.
10. **Whatever stops a booking stops it being held**: ages, what somebody needs first, a parent's signature
   and agreements, in that order, then the gear. Nobody pays for a place they then cannot have.

## Considered

- **Giving the place back on the minute, and refunding whoever paid late.** Rejected: a member who paid
  with a minute left could lose the court because their bank was slow.
- **Holding it until the provider answers, however long.** Rejected: a provider that is down would keep a
  court empty all evening.

## Consequences

- A place can be kept up to 30 minutes past its time, only while the provider has said "paid" or has not
  answered.
- The minute's sweep asks the provider about orders that hold a place, five at a time.
- No database change: the states, the claim and the orders are all there already.
