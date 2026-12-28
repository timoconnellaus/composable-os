# ADR 2412: A guest has a page of their own, for one visit

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 181). Builds on ADRs
[2381](2381-a-guest-signs-from-a-link.md) and [2292](2292-one-door-code.md).

## Context

A friend should sign before they come, and not need an app or an account to do it.

## Decision

1. **One link for one visit.** `/guest/<id>` with 256 random bits, kept as a hash. It ends with the visit, or
   when the visit is cancelled, when a newer link is sent, or when staff merge the friend with somebody else, whichever of the two is kept.
2. **It is emailed when there is an address**, and the member is not shown it. Else the member gets it once, to
   pass on. Nobody is texted. Once the friend's record has an address, or holds anything but guest visits
   (a plan, an order, a booking of their own), the link the member had ends. A new one goes to that address,
   and with no address they sign at the desk.
3. **The page shows what was typed for this visit** and the gym's own words. It never shows what a record holds.
4. **They say who they are and sign on it.** The youngest age, the limits and what the class asks first are
   judged again there. Signing goes through the same code as every other link (`operations/link-signing.ts`).
   Whoever is too young to sign is told that a parent signs at the desk.
5. **How to get in is on the page too**: the one door code, only while they may come in, asked for with a
   press and never in an email. At a linked door they have no key, so the page says to come in with the member.
6. **The door asks one more question for a guest** (`guests/door.ts`, called by `mayComeIn`): is the member in,
   is the friend within the limits, and are they old enough. With "has to be there" on, the member must have
   checked in within three hours.
7. **There is no photo of a guest**, so staff are told to check their ID. The same line shows for a member
   who said no to a photo.

8. **What is typed on a link is written to a record only while the record holds nothing but guest visits**
   (`guests/known.ts`). An address is what somebody signs in with, so whoever holds a passed-on link must not be
   able to set one for a member.
9. **A guest gets one email that they are coming and one that it is off, both from the host.** The pack's own
   booking and cancellation emails skip them. A reminder, a new time and a new coach still come from the pack,
   in words that ask nobody to sign in.

10. **The page asks whom to call in an emergency as the gym asks its members** (ADR
   [2383](2383-an-emergency-contact-and-care-details-are-read-one-person-at-a-time.md)): needed, asked or off.
   It is kept on their record and never shown on the page again.
11. **Check-in closes for a guest as for anybody** (ADR
   [2331](2331-check-in-closes-and-a-place-can-go.md)). After it their page gives no code and
   says when it closed.
12. **Whoever is on hold or suspended brings nobody.** The door stops their guest too, even when the bookings
   were kept.
13. **What to bring is on the page as a list.** They are not asked how they will get each thing: hire and sale go
   on an account, and they have none. The desk lends or sells it to them.

## Considered

- **One link with a guest at an event** (ADR [2433](2433-a-place-is-booked-for-somebody-by-name.md), `/waiver/<id>`). Kept apart: that one is for a ticket somebody paid
  for, with no limit on how often they come. Both sign through the same code.

- **An account for each guest.** Rejected: most come once.
- **The waiver link of stage 178 with more on it.** Rejected: that one belongs to a person and lasts two weeks.
  This one belongs to a visit, and both sign through the same code.

## Consequences

- Whoever holds the link can say they are the friend. It proves no more than that, as in ADR 2381.
