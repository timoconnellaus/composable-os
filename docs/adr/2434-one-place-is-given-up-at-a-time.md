# ADR 2434: One place is given up at a time, for what the screen said

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 183 step 3). Amends ADRs
[0429](0429-payments-gatekeeper-verified-events-and-refunds.md) and
[0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md).

## Context

A ticket could only be refunded by staff, as a whole order. Gyms publish steps: money back until a week
before, credit until two days before, then nothing.

## Decision

1. **The steps are fields on the event**: days before for money, hours before for credit, and the share of
   each. `sdk/pull-out.ts` works out the step. The screen, the quote and the host all ask that one function.
2. **`order.pullOut` gives one place up.** The ticket is void and the place is free in the same write. The
   buyer sends what they were shown; if it has changed since, it is refused with what it is now.
3. **One place's share** is what its line cost after money off, split evenly, with odd cents on the first.
4. **Credit is there at once. Money goes back as every refund does**, once a person approves it. What
   credit had paid goes back as credit. For what was paid in cash, admins are told to pay it back.
5. **The order stays paid while somebody on it is still coming**, even when all its money has gone back.
6. **Only the buyer or staff** give a place up. Staff may give more than the steps do. When the business
   calls the event off, everything comes back whatever the steps say. A pack's automation may record that
   without `orders:refund`, as a class the business cancels does (ADR 0560): it chooses no amount, and a
   person with that permission still approves the money. A ticket already used comes back too: an event
   called off after people were ticked in was still called off. Only this gives a used one back.
7. **A free place can be given up until the event starts**, with or without steps.

## Considered

- **Cancel the order and book again.** Rejected: the others on it would lose their places.
- **Send the money with nobody's approval.** Not decided here: refunds keep the approval they have.

## Consequences

- A place can't be given up while a deposit's balance is owing. Staff cancel the order.
- `core_pull_out` keeps what each place gave back and why, one row for each.
