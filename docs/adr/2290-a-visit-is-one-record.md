# ADR 2290: A visit is one record, whatever let the person in

Status: accepted, 2026-12-25 (stage 169). Builds on
[ADR 0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md) (attendance).

## Context

A business wants to know who came: for a goal, a challenge, a milestone, or a person nobody has seen
for a month. A tick on a class list says it for classes only. Someone who comes with nothing booked
leaves no trace, and counting ticks, tablet check-ins and door openings together counts one evening
three times.

## Decision

1. **A visit is a row of `core_visit`:** the Person, the location, when, how (the tablet, the code
   shown, staff, a door, a class) and the booking they came for, if any. Whatever counts visits reads
   this table and nothing else.
2. **One visit for one Person in three hours.** The write holds the rule: it locks the Person's row,
   then adds to the visit there is or makes one. Two check-ins at the same moment make one visit.
3. **A booking ticked as here is a visit.** An object says which state means they came
   (`personRules.came`), so a pack adds nothing. Unticked, the visit goes, unless they also came in
   another way. Ticked after it was over, the visit is when it was on. One the host marks by itself because
   nobody did (`states.after`) is no visit: nobody saw them.
4. **The code shown on someone's phone counts as a visit.** Nothing at a keypad says who pressed it.
5. **Checking in ticks what they have booked** in the next hour, or are in now, once staff could tick
   it themselves. A one to one opens at its start: someone early has a visit that names it, and it
   stays booked, so it can still be moved or cancelled.
6. **Staff who let someone past a reason say why.** The reasons passed, who passed them and why are
   kept on the visit (`visit.checkIn`, `anyway: { rules, reason }`). Any other reason still stops them.
7. **Customers are never told how busy it is.** Only staff read `visit.list`.
8. A merge keeps both people's visits, those within three hours of each other as one. An erase
   removes them.

## Consequences

- Classes attended before this have no visit. A count that starts earlier must say so.
- A phone that shows the code to someone who then stays home is a visit that did not happen. A linked
  door (piece 50 of the gym app plan) writes a visit when it opens instead.
- Migration 2490 only adds tables.

## Note (2026-12-25): with more than one location (stage 168)

A visit from a ticked class is at the class's location. Three hours are one visit at each location:
someone who comes to a second one in that time has come to both.

## Amended 2026-12-27: who has stopped coming (stage 173, [ADR 2334](2334-who-is-here-and-who-has-stopped.md))

`visit.stopped` lists people with a running plan and no visit in so many days.

## Note (2026-12-26): a door that opens by itself (stage 190)

An opening by app, card, fob or code is a visit, at the time it happened, even when the door tells of it later
([ADR 2504](2504-what-a-door-says-happened.md)). Staff opening a door is not one.

## Note (2026-12-28): a member's guest (stage 181)

Somebody a member brings has visits of their own, counted like anyone's. What they came on is a row beside it
(`core_guest_visit`, [ADR 2410](2410-one-rule-says-who-may-bring-a-guest.md)).
