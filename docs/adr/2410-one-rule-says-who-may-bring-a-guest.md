# ADR 2410: One rule says who may bring a guest, and what it costs

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 181). Builds on ADRs
[2290](2290-a-visit-is-one-record.md) and [0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md).

## Context

Gyms let members bring a friend, and each does it its own way: one a month with one plan, once ever in the
recovery room, three times a year whoever brings them. The booking screen, the desk and the door each need the
same answer.

## Decision

1. **The rule is one settings record** (`guests` in `core_settings`), and one module judges by it
   (`packages/core/src/guests/rule.ts`): for the app, the desk, the friend's link and the door. A plan, a class
   type or a room may differ from it.
2. **A guest is one row, `core_guest_visit`**, whatever they come to. It holds who brings them, the day, what
   it cost and what became of it. The counts read this table alone.
3. **An object says that a guest can be brought to it** with `guests`: `place: "own"` where the guest has a
   booking of their own (a class) and `place: "inside"` where they are among those the member's booking is for
   (a room). The host reads the rest from behaviours the object has already. A pack writes no guest code.
4. **A refusal is said in one order**: guests are off, the member is on hold or has no plan that may, this
   takes no guests, the guest themselves, that they are somebody's guest at that time already, how often they
   have come, how many at a time, and what is left to pay
   with. Staff may let somebody past any but a hold, with a reason.
5. **It costs a free one, then a visit of a pass, then the price.** The screen says which before anyone
   books, and the booking is refused if that has changed since.
6. **Free ones start again on the first of the month or the year** and never add up.
7. **Two at once.** Guests are booked one at a time, under a lock, and the write counts again. So the last
   free one, and a friend's last visit, are given once, and nobody is a guest in two places at one time.

## Considered

- **A guest as a kind of pass a member holds.** Rejected: "the same person three times a year, whoever brings
  them" is about the guest, and no pass of a member's knows it.
- **Rules on each class type.** Rejected: a gym sets this once, and a few rooms differ.

## Consequences

- A gym that leaves it off writes nothing, and one that turns it off keeps what is booked.
- A pack that books something new adds one line to be open to guests.
