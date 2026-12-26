# ADR 2203: "Owes money" is one list, for staff who manage subscriptions

Status: accepted, 2026-12-25 (stage 160; [the spec](../stages/160-joining-fees-and-late-payments.md)).
Builds on ADRs [2201](2201-an-amount-waits-for-the-next-payment.md) and
[2202](2202-what-happens-when-a-payment-fails.md).

## Context

Staff need to know who owes money, how much, for how long and how often the card was tried, and to
write to them. The person at the desk who runs memberships needs it, not every coach.

## Decision

1. **One read, `owing.list`**, longest first, with failed payments and orders that are owed together
   for each person. It is a core page ("Owes money", `/owing`), so every product can place it. Gym,
   CRM and the fixture put it with their payments.
2. **`subscriptions:manage` opens it and everything on it**: `owing.get`, `owing.message`,
   `owing.send`, `owing.writeOff`, `charge.add` and `charge.remove`. The settings need
   `settings:manage`.
3. **A message is written by the host first** (`owing.message`) and staff may change it before
   `owing.send`. It is not sent when nothing is owed any more.
4. **A person reads their own with the same `owing.get`**, which gives them their own and nobody
   else's.
5. **An assistant can read the list.** An amount it adds waits for a person to approve. Only a person
   can send a message, stop asking for a payment or change the settings.

## Consequences

- A coach without the permission sees neither the page nor the card on a person's page.
- The list reads at most 500 debts at once.
