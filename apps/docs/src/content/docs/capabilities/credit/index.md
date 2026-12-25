---
title: "Credit and gift cards"
description: "One balance a person has with the business. Refunds, gifts and gift cards go into it, it pays first at any checkout that is not a plan, and every change is a line that is never edited."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

One balance a person has with the business. Refunds, gifts and gift cards go into it, it pays first at any checkout that is not a plan, and every change is a line that is never edited.


## What it is for

A member's class was cancelled, or they won a prize, or an aunt bought them a gift card. Each puts
money into one balance they have with the business, and the balance pays for things there. A gym
sees "Gym credit", a trade business "Business credit": the words follow the product's glossary.

Staff give credit with a reason and take it back. The member sees the balance and what went in and
out. The owner sees what the business owes in credit.

It cannot be swapped for cash, and it is not points: an amount of money is an amount of money.

## Concepts

- **Credit**: a person's balance, one for each currency.
- **Gift card**: an amount bought for someone, emailed with a code on the day the buyer chose.
- **Entry**: one line of the ledger. Money is put in, held for an order, spent, released, refunded,
  taken back, or runs out. An entry is never edited.
- **Hold**: what an open payment page is counting on. It goes back if the page is not paid.
- **Last day**: an amount can run out. What runs out first is used first.

## How the pieces fit

The ledger is in the database, whose triggers keep each balance and refuse one below zero. The
orders pipeline draws on it: a checkout holds, a payment spends, a refund puts back. Gift cards are
the same ledger with no person until a code is used. The minute's job sends the gift cards that are
due and takes off what ran out.

## Main flows

1. **Paying.** The buyer sees the total, what their credit pays and what is left for the card. They
   can leave their credit alone. If credit covers it all, it is paid at once.
2. **A gift card.** Someone picks an amount, a name, an address and a day, and pays. The email goes
   on the day. The person adds the code to their credit, or a guest uses it at a checkout. Staff can
   send it again; to a different address, an admin approves it first.
3. **A refund.** The card's part goes back to the card after approval. Credit's part goes back to
   credit. Money back as credit is a choice the buyer makes, and staff say that they agreed.
4. **Giving credit.** Up to a limit in 30 days at once. Over it, an admin approves.

## What is built

The ledger, paying, refunds, gift cards, the limit, the report, the staff screens (a person's
Payments tab, an order, Credit and gift cards under Orders, Settings) and the blocks for a
company's own site and phone app.

Not built: credit off a plan's next payment, rewards that pay in credit, selling a gift card at the
desk, and a hosted page that sells gift cards. Payments have run against the fake provider only.


## Reference

Generated from the code:

- [Operations](/capabilities/credit/operations/)
- [Permissions](/capabilities/credit/permissions/)
- [Behaviours](/capabilities/credit/behaviours/)
- [Screens](/capabilities/credit/screens/)
- [Decisions](/capabilities/credit/decisions/)

The specification is stage 155's, [155-gym-credit-and-gift-cards.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/155-gym-credit-and-gift-cards.md).

This page is [stored-value/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/stored-value/docs/overview.md), written by hand beside the code.
