# ADR 2412: A guest has a page of their own, for one visit

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 181). Builds on ADRs
[2381](2381-a-guest-signs-from-a-link.md) and [2292](2292-one-door-code.md).

## Context

A friend should sign before they come, and not need an app or an account to do it.

## Decision

1. **One link for one visit.** `/guest/<id>` with 256 random bits, kept as a hash. It ends with the visit, or
   when the visit is cancelled, when a newer link is sent, or when staff merge the friend with somebody else.
2. **It is emailed when there is an address**, and the member is not shown it. Else the member gets it once, to
   pass on. Nobody is texted. Once the friend's own record has an address, because they joined, say, the link
   the member had ends and a new one goes to that address.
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

## Considered

- **An account for each guest.** Rejected: most come once.
- **The waiver link of stage 178 with more on it.** Rejected: that one belongs to a person and lasts two weeks.
  This one belongs to a visit, and both sign through the same code.

## Consequences

- Whoever holds the link can say they are the friend. It proves no more than that, as in ADR 2381.
