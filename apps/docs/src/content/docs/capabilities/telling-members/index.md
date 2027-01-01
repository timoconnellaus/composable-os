---
title: "Telling members about a change"
description: "One message to the right people about new hours, a rule, a class or a price, who opened it, and a new price for people who have already joined."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

One message to the right people about new hours, a rule, a class or a price, who opened it, and a new price for people who have already joined.


## What it is for

A business changes its hours, a booking rule or a price, and the right people need to hear in time. Staff
say what's changing, pick who hears, change the words, and send it by app, email and text. They see who
has opened it and can send it again to the rest. A new price can be raised for people who have already
joined, each told what they pay now, what they will pay and when.

## Concepts

- **Notice**: one thing told to people. It isn't news and offers, so it needs no yes to those, and a no to
  them never stops it.
- **Who hears**: everyone, people on a plan, at a location or booked in a class, or people staff pick. A
  child's message goes to their parent or guardian.
- **Told later**: for a new price, somebody in a contract, on a pause or with another change under way.
  They are told when that is over, with the full notice from then.
- **Left out**: somebody leaving, somebody with a price of their own, a plan a child pays for, and those who
  joined lately if staff say so. Their price doesn't change.
- **Not told**: nothing reached them, or they are a child with no parent or guardian on file. For a new
  price, an alert on the phone isn't enough until they open it. Their price doesn't change either.
- **Opened**: opened in the app or on the website, signed in. Reading the email isn't counted.

## How the pieces fit

- `core_notice` is what was said, `core_notice_person` a row for each person, `core_price_rise` the new
  price and its terms, and `core_rule_change` a rule with its old and new values.
- The people are worked out when it goes, by the runner's minute step, which also sends it, follows what
  became of each message and starts what is due.
- A new price is written on a subscription only after an email or a text to its payer was taken, or they
  opened it signed in. A message that goes late has its days worked out again first. The payment
  provider is then asked for the new amount at that person's next payment, as for any price that moves
  ([subscriptions](/reference/operations/subscription/)).
- A booking keeps the rule that stood when it was made. The host reads the setting as it was then, and a
  pack does nothing for it. A setting can change on a day once its pack marks it with `says`.

## Main flows

- **Tell people.** Tell members, New message. Pick what's changing and who hears. The page shows what one
  person gets, with their own details filled in. Send a test to yourself, then send it now or later.
- **Raise a price.** Pick the price, the new amount and the first day. The page says the soonest day the
  notice allows, who hears now, who hears later and who is left out.
- **See who has read it.** Each notice lists everyone, with "Opened" and the day. Send again reaches those
  who haven't, once a day at most.
- **Change your mind.** Keep one person's price, or call the new price off, with a reason. Those already
  told get a message saying that their price stays the same.
- **Join before the day.** Somebody who joins before the new price starts pays the price then and keeps it.
- **Read it later.** People find what they were told in My account, under "What's changed".

## What is built

All of the above. Raising the price for people who have already joined is off until an admin turns it on,
and the settings page says to ask a lawyer first. Prices have moved on the pretend payment provider only,
never on a real Stripe account. Not built: a rise every year by itself, and one tied to inflation.


## Reference

Generated from the code:

- [Operations](/capabilities/telling-members/operations/)
- [Permissions](/capabilities/telling-members/permissions/)
- [Behaviours](/capabilities/telling-members/behaviours/)
- [Screens](/capabilities/telling-members/screens/)
- [Decisions](/capabilities/telling-members/decisions/)

The specification is stage 188's, [188-tell-members-about-a-change.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/188-tell-members-about-a-change.md).

This page is [notices/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/notices/docs/overview.md), written by hand beside the code.
