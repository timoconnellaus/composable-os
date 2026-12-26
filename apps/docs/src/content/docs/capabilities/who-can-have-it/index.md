---
title: "Who can have it"
description: "One rule for who may buy a plan, a price, a pass, a ticket or an offer, the proof people show for it, and one deal on a membership."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

One rule for who may buy a plan, a price, a pass, a ticket or an offer, the proof people show for it, and one deal on a membership.


## What it is for

A business sells some things only to some people: an intro to someone who has never been, a cheaper
price to a student, an offer to a family. It ticks who can have it once, on the thing itself, and the
host holds to it wherever that is sold: on the web, in the app, at the desk and for an AI.

## Concepts

- **Who can have it**: new people, coming back, locals, people with proof, families, people on a plan.
  More than one may be ticked; nothing ticked is anyone. Whether they have been before is one question
  and who they are is another: any tick answers its own question, and both must hold, with the ages.
- **New people** have never had a plan or a pass or come to a class. Something from the shop or an event
  ticket does not count.
- **Coming back** is someone who has been, has nothing now, and stopped so many months ago.
- **The same person**: another record with the same address (a `+tag` aside), mobile, or name and date of
  birth counts as them. A family is not one person.
- **Proof**: a kind the business takes (Student, Senior), and one person's: waiting, good until a day,
  not accepted, or over.
- **Offer on a membership**: a lower price for the first payments, or for as long as someone qualifies.
- **The permission `proof:check`**: held by admins and given to others one by one. It sees the cards to
  check, says yes or no, and changes a last day.

## How the pieces fit

- An object says who its records are for with [`whoCan`](/reference/behaviours/#whocan), and that having
  one means someone has been here with [`joined`](/reference/behaviours/#joined).
- The host asks right after ages, when an order or a membership starts, and refuses with one sentence
  that says what to do next. A person on the staff may go ahead with a reason, which is kept.
- `person.whoFits` answers for a list, so a screen shows only what is theirs. `discount.onSale` says
  what the offers that apply by themselves make each thing cost.
- A membership's deal is kept beside it (`core_subscription_deal`). The host works out the price and asks
  the payment provider for it. One that stands on something is looked at every day, for the next
  payment.
- The host's own emails say a card was accepted or not, that proof ends in four weeks, and that a price
  is going to change.

## Main flows

- **A student price.** The business adds Student in Settings, Proof for prices, and a price on a plan for
  people with that proof. A member asks for it, and sends a photo of their card from the phone app or
  shows it at the desk. Staff press Yes in Cards to
  check. The member joins at the price. Four weeks before the last day they are told what it
  becomes, and the first payment after that day is the usual price.
- **A family.** The first child on a plan pays the usual price and the next ones less. When the first
  leaves, the others are worked out again from their next payment, and whoever pays is told first.
- **New people.** An offer for new people is shown with the usual price crossed out and what follows it. A
  member who had a pass last year is told it is for new people, and sees what is for them.
- **Let someone past.** Staff at the desk see why, press on with a reason, and it is kept.

## What is built

The rule on plans, prices, passes, tickets and offers; proof and its pages; offers and family prices on
memberships; the emails; a photo of the card from the phone app, private to the person and the staff
who check it, and deleted with the answer. Money off a joining fee and locals by distance are not built.


## Reference

Generated from the code:

- [Operations](/capabilities/who-can-have-it/operations/)
- [Permissions](/capabilities/who-can-have-it/permissions/)
- [Behaviours](/capabilities/who-can-have-it/behaviours/)
- [Screens](/capabilities/who-can-have-it/screens/)
- [Decisions](/capabilities/who-can-have-it/decisions/)

The specification is stage 170's, [170-offers-and-who-can-have-them.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/170-offers-and-who-can-have-them.md).

This page is [who-can/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/who-can/docs/overview.md), written by hand beside the code.
