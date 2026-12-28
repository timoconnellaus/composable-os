# ADR 2331: Check-in closes, and a place can go to somebody else

Status: accepted, 2026-12-27 (the owner, for all pieces of the gym app plan; stage 173). Builds on [ADR 2330](2330-a-move-made-before-a-moment.md), [ADR 2291](2291-may-they-come-in-now.md)
(may they come in now) and [ADR 2240](2240-what-a-late-cancel-or-a-no-show-costs.md) (what a no-show
costs).

## Context

Some gyms shut the door on a class: nobody checks in a quarter of an hour after it starts, or five
minutes before, when the place goes to whoever is waiting. A person who arrives late must hear why,
and must not hear it from a tablet with others behind them.

## Decision

1. **`personRules.came.closes` names the moments** after which a person cannot check themselves in.
   Staff are never bound: a coach ticks somebody at any time.
2. **Two moments for a class**: so long after the start, and the time places are given away. The
   second is only for somebody who had their place by then. Somebody booked later keeps theirs.
   **Nobody loses a place before they could check in**: a time that falls before check-in opens
   becomes 5 minutes after it opens, and with less than that before the start, or check-in opening at
   the start, no place is given away. The host works this out (`within`, on a window's number), so
   the settings, a class type and a location can't be set against each other.
3. **The tablet says "Please see the desk" and nothing more.** The person's own phone says
   "Check-in closed at 5:45 pm", and the door's log gives staff the reason `checkin_closed`. If a
   plan lets them into the building anyway, the phone still opens the door.
4. **A place given away is a state of its own**, `given_away`, or `no_show_given` where the business
   says it counts. The first gives the class back. The second is a no-show in every way: the use
   stays spent, the fee and the count of missed classes apply, and staff can let the person off.
   Neither holds a place, so the next person has it by the waitlist's own rule.
5. **The free place is offered after the waitlist's cut-off too**, to everyone still waiting, since
   it comes minutes before the start.
6. **They are told.** The reminder gives the time to check in by, and a message goes the moment the
   place does. Staff can let the person back in while there is room.
   A paid place given away is owed its money back. Letting the person in withdraws a refund nobody
   has been asked for yet. Once it has been asked for or paid, staff are told to add them as a
   walk-in and take the payment again. Letting in asks everything a booking asks: somebody on hold,
   suspended or with something to sign waits until that is settled. What was kept for them to borrow
   (ADR 2454) is free as the place goes, and is kept again, if it still can be, as they are let in.
7. **An adult's place goes with the child's.** A place the host made for an adult with a child
   ([ADR 2271](2271-the-adults-place-is-made-with-the-childs.md)) is not given away by its own clock,
   or a parent already in the room could lose it because only the child was ticked. When the last
   child with them there loses theirs, the adult's goes the same way in the same step, unless they
   are ticked in.
8. **Doors that open by themselves close with it** ([ADR 2501](2501-a-doors-list-is-worked-out-ahead.md)).
   A card, a fob or a code is the person checking themselves in, so a booking stops opening the door
   when its check-in closes. Somebody who already came in there for that class is not late: their
   card still works if they step out. A plan that lets them in without a booking still does.

## Consequences

- Coming in by a linked door is a visit, not a tick on the class's list. A gym that gives places away
  still ticks people on the list or has them check in, or somebody already in the room loses theirs.

- To begin with a running gym has no closing time and gives no place away, so nothing changes. A new
  gym starts with check-in closing 15 minutes after the start.
- The message is an automation of its own. A gym already running connects it before it gives places
  away, as with every new automation.
