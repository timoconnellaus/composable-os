# ADR 2283: A price of its own at a location

Status: accepted, 2026-12-25 (stage 168). Amends ADRs
[0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md) and
[2110](2110-a-plans-prices-are-records.md) with dated notes, and changes stage 64's "prices differ by
separate plans".

## Context

Stage 64 chose a plan for each location with its own price, because a price by home location invites
disputes when a member moves. Gyms sell one plan at different prices by club, and count and change
it as one. The dispute is about when a price changes, which can be said.

## Decision

**A price is `byLocation` (ADR 2280), and what is charged is the price where it belongs.**

1. **A plan and a pass are priced at the home location** of the Person who will hold it. A class or
   an appointment is priced where it is held.
2. **`subscription.quote`, the shop's list and the charge read it through one function**, so nobody
   is shown one price and charged another.
3. **When a member moves home, their price moves only if some location has its own price for it.**
   Otherwise what they agreed stays agreed.
4. **It moves with the next payment, the one after it, or never**, as the business chose. The
   payment already taken is never changed and nothing is charged for the difference.
5. It uses the move ADR 2110 already has, so the provider is told the same way and once.
6. **A price that is on its way to another one, agreed at joining, stays on its way**: the amount it
   moves to becomes the new location's.
7. **Moving home is refused while the membership has another change under way**
   (`home_change_open`).

## What was not chosen

- The day of the change with part of a month's money back or owed: no plan here charges for part
  of a period.

## Consequences

- A price changed at one location does not change what its members pay, as ADR 2111 says for any
  price.
- Not run against the real payment provider. The runbook's part 9 covers the move it uses.

## Note (2026-12-26): joining fees and offers

A joining fee may differ at a location, and it is the home location's that is asked, as the price is.
An offer, or a price for some people, comes off the location's own price wherever it is quoted or
charged. When a member moves home, an offer that is running goes on, off the new location's price;
one on the first payments keeps the price it was agreed on.

## Amended 2026-12-26 (stage 188)

A location's own price is raised by itself: the people whose home it is are told, and nobody else (ADR
[2481](2481-a-new-price-for-people-who-have-joined.md)).
