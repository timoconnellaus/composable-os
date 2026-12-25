# Stage 155: Credit and gift cards

Status: spec agreed (owner, 2026-12-25)

Read first: [stage 34](34-discounts-vouchers-and-credit.md) (steps 7 and 8, decision 13), ADRs
[0427](../adr/0427-orders-and-verified-payments.md),
[0429](../adr/0429-the-payments-gatekeeper-and-refunds.md) and
[0694](../adr/0694-paid-another-way.md).

## Goal

A person has one balance with the business, and it pays for things. Refunds, rewards, prizes and
gift cards all go into it. In the Gym product it is called "Gym credit".

## What is built

1. **The ledger.** One balance for each person and currency, and one for each gift card. Every
   change is a row that is never edited: put in, held for an order, spent, given back, run out,
   taken back. The balance is the sum of the rows and cannot go below zero.
2. **Staff** see the balance on a person's Payments tab, give credit (an amount, why, and whether it
   runs out) and take it back. Over the limit an owner sets, it waits for approval.
3. **Paying.** At any checkout that is not a plan, the buyer's credit is used first and the card
   pays the rest. "Don't use my credit" leaves it alone.
4. **Refunds.** What credit paid goes back to credit, and what a card paid goes back to the card.
   Staff may give a card's payment back as credit instead, only when the person agreed.
5. **The member** reads the balance and what went in and out, in plain words.
6. **Gift cards.** Fixed amounts, bought for someone and emailed on a chosen day. The code adds the
   money to a person's credit, once, or pays at a guest's checkout.
7. **Reports.** What the business owes in credit and gift cards, and what ran out.

## Settings (Settings, Payments)

| Setting | Starts as |
| --- | --- |
| Credit runs out after | never |
| Gift cards | off (no amounts) |
| Gift cards run out after | 3 years, and never less |
| Staff can give up to | $50.00 in 30 days without approval |

A business already running sees no change: nobody has credit and no gift card is for sale until
staff give one or an admin sets the amounts.

## Not here

Rewards that pay in credit (piece 49), taking credit off a plan's next payment (piece 20), points.

## Acceptance

- Two tills spending the last $20.00 at once: one succeeds, the other is refused.
- An order part credit and part card, refunded, puts each part back where it came from, also when it
  is refunded in two goes.
- A gift card bought for someone else arrives on its day and can be added once.
- Merging two people adds their balances. Erasing one keeps the ledger without the name.
- Credit is never shown to another member, or named in a message on a lock screen.
- A gift card can be bought with the day it is sent chosen; a member adds it to their credit and pays
  the difference; staff record a $200.00 government voucher as credit on a child; a guest enters a
  gift card's code and sees the total drop before paying.

## Suggested build order

1. The ledger and its rules in the database
2. Credit in the host: giving, paying, refunds, reports
3. Gift cards in the host
4. The staff and member screens

## Status

- **Step 1** — in progress — branch `claude/project-thread-rooh6r` — The ledger and its rules in the database

- **Step 2** — in progress — branch `claude/project-thread-rooh6r` — Credit in the host

- **Step 3** — in progress — branch `claude/project-thread-rooh6r` — Gift cards in the host

- **Step 4** — in progress — branch `claude/project-thread-rooh6r` — The staff and member screens
