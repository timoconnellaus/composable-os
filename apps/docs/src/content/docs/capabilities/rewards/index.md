---
title: "Rewards"
description: "What a customer gets for a friend who joins and stays, for visits and years, and from businesses nearby."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

What a customer gets for a friend who joins and stays, for visits and years, and from businesses nearby.


## What it is for

A customer sends a friend a link. When the friend joins and stays, each gets what the business chose: money
off the next payment, credit, or free time. A customer who reaches 50 or 100 visits hears about it, and
Home can say so for whoever agreed to that. Perks are offers from other businesses, for customers alone. All
of it is off until the business sets it.

## Concepts

- **Link**: one for each customer, `/friend/<code>`. The code says nothing by itself.
- **Referral**: one friend tied to one customer, with what was promised that day.
- **Reward**: one thing given to one person, once: for a friend, for joining, or for a milestone.
- **A visit to give away**: a link that gives a friend one pass of their own, each month or once.
- **Milestone**: a number of visits, or years as a customer.
- **Perk**: who gives it, what it is, a picture, and a code or "Show this", for chosen plans, locations and time.

## How the pieces fit

- `core_referral`, `core_reward`, `core_milestone` and `core_free_visit` hold what happened. The choices are
  one setting, `rewards`.
- The first link a friend uses counts, and a friend counts once. The friend's page answers everybody the same,
  and the email to that address says what is true, so it can't be used to ask who is a customer.
- "The same person" is the rule [Guests](/capabilities/guests/) uses. Somebody who had a membership in the last two
  years is not new.
- Money off is an amount below zero on the next payment, and the order says the usual price and what came
  off. Free time moves the next payment date by exactly that long.
- The minute's work moves each on: who joined, whose days are up, who left, what to give, which visit was
  somebody's 100th.
- Visits are counted when they are asked for. Nothing keeps a running total.
- [Community](/packs/community/) posts the shout-outs. The host picks who: only somebody who said yes in What others
  see, and is 18 or over.

## Main flows

- **Bring a friend.** In Account the customer copies or shares their link. The friend leaves a first name and an
  email, and joins with that address within the days given. The customer reads "Joined, 12 days to go", then
  the day the reward was added.
- **Two customers, one friend.** The earlier link counts. The other is told so by email.
- **The friend leaves early.** Before the days or payments are up, or before cooling off is over, nobody gets
  anything. Joining again doesn't start it afresh.
- **A visit to give away.** The friend gives their name, email, mobile and date of birth, and the pass goes on a record of their
  own. It is for somebody new, once at any location.
- **A milestone.** Some minutes after the visit, a card on Home says "100 visits!", and an email. The class list
  says "100th visit" beside the name that day.
- **A perk.** Pressing it asks the host for the code, which is written in the audit log.
- **On a person's page.** Staff see who they brought, who brought them and what they were given, hand a gift over,
  or take a reward back with a reason.

## What is built

The operations, Settings, Rewards, the friend's page, Bring a friend, Perks and the milestone's card for the phone app
and the website, Friends and rewards on a person's page, "100th visit" on the class list, and Community's shout-out.

Free time and money off haven't been tried against Stripe's test mode yet: the runbook says how to check both.


## Reference

Generated from the code:

- [Operations](/capabilities/rewards/operations/)
- [Permissions](/capabilities/rewards/permissions/)
- [Behaviours](/capabilities/rewards/behaviours/)
- [Screens](/capabilities/rewards/screens/)
- [Decisions](/capabilities/rewards/decisions/)

The specification is stage 189's, [189-bring-a-friend-milestones-and-perks.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/189-bring-a-friend-milestones-and-perks.md).

This page is [rewards/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/rewards/docs/overview.md), written by hand beside the code.
