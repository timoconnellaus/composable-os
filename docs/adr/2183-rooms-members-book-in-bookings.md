# ADR 2183: One room record serves classes, one to ones, members and hires

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 158 steps 2 to 4). Builds on ADRs
[2180](2180-a-room-shared-by-the-place.md), [2181](2181-a-customer-books-a-rooms-free-time.md) and
[2182](2182-a-plan-counts-room-bookings-apart.md).

## Context

`bookings.room` is where a class or a one to one is held. Venue hire
([stage 57](../stages/57-events-venue-hire.md)) plans hires of rooms by outsiders. Members now book a
sauna, a studio or a court for themselves. Three records of one room could each say it is free.

## Decision

1. **The room gains what members need** (`bookable` off until a person turns it on, whole or by the place,
   most people, hours, step, minutes kept free, limits, ages). A booking of it is `bookings.roombooking`, a
   time staff keep is `bookings.roomblock`. Both hold the room as a class does.
2. **A price is for a length**: `bookings.roomlength` has the minutes, a price with a membership, a price for
   everyone else and one for each extra person. `bookings.roomprice` is another price for starts on some
   days between two times, past midnight too. **Where two cover a start, the lower one is charged.** 0 is
   free, and empty is not for sale to them. The public reads
   prices only while the room is open to customers.
3. **In a room shared by the place, each person pays the price** unless the extra person has their own.
4. **A plan covers the first person.** Extra people are paid for at the business, and the booking keeps what
   is owed, at the host's price. A member told another amount is told the new one and asked again.
5. **Nothing is paid in the app.** Someone with something to pay does it at the business, where the room
   allows that. Card payment is piece 31's.
6. **Free to cancel or move until the room says** (4 hours before, unless changed). After that a member can
   do neither, and is told they can still come. Staff still can.
7. **Closing a time says who is in the way first.** Blocking a room lists the bookings it would cancel and
   changes nothing until it is asked again with the ones shown. Only those are cancelled: if another was
   made in between, nothing changes and it asks again. Each person is told by the host's email.

8. **It opens the door for the person it is for** ([ADR 2291](2291-may-they-come-in-now.md)): from a few
   minutes before until it ends, once anything to pay is paid. A cancelled or moved one does not.
   Checking in moves it to `attended`, which is one visit; staff can put that right. **Extra people have
   no name on the booking, so they get no code**: they come in with the person who booked. A parent who
   books for a child gets none from it either.

## Considered

- **A pack of its own.** Rejected: it would need its own rooms, and two packs would claim one.
- **The later or dearer price winning.** Rejected: a member would be charged more than a price they were
  shown.

## Consequences

- Hire of a room by outsiders (stage 57) adds its own booking on this same room record.
- A room set up before this stays the staff's until a person opens it. While it is open, a class over a
  booking is refused and staff are shown whose it is.
