---
title: "Warnings, suspensions and set fees"
description: "Write down what someone did, tell them what follows by the business's own steps, hear their side, and take it back."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Write down what someone did, tell them what follows by the business's own steps, hear their side, and take it back.


## What it is for

Somebody breaks a rule of the business. Staff write down what happened, the business's own steps say what
follows, and the person reads it in plain words, with a way to answer. Everything it did can be undone.

## Concepts

- **Warning**: one record of something a person did, and what the business did about it: only written
  down, a warning, a suspension, the end of a membership, or a set fee.
- **Step**: what follows the 1st time, the 2nd, the 3rd and so on. Staff can choose something else.
- **Counts**: a warning counts toward the next step until it is older than the months the business set.
  One that was taken back, or only written down, never counts. Nor does a fee.
- **Suspension**: a hold ([On hold](/capabilities/on-hold/)) of the kind `suspended`, made by a warning.
- **Set fee**: a name and an amount on the business's list, as it is or for each so many minutes.
- **Can't join again**: someone whose membership was ended can't buy or book until staff let them back.

## How the pieces fit

- `core_warning` holds each one, and `core_warning_message` what was said about it since. The private
  note and the photo are read only by staff with `people:hold`. An AI never reads them.
- A suspension uses `person.hold`'s own answer to "may this person book?", so bookings, the desk and the
  door need nothing new. An object says how its bookings are given back or lost with
  [`personRules`](/reference/behaviours/#personrules).
- Payments of a plan are paused and started again through the payment provider, as staff would do it.
  While any suspension that stops payments stands, what the person holds stays paused. Every hour the host
  checks that, asks again for anything the provider didn't confirm, and tells owners which payments go on.
- Someone who leaves while their payments are stopped by a suspension leaves at once, with no notice to pay.
  A plan still waiting for a health answer takes its first payment after the suspension as well.
- An owner may always suspend, end a membership or take a step back. A business can let managers do it too:
  the accounts marked as a manager in Settings, Users.
- A set fee is a waiting charge ([Joining fees and late payments](/capabilities/late-payments/)).

## Main flows

- **Give a warning.** On a person's page staff choose the house rule and write what happened. The next
  screen has the step picked, what it does to bookings, the door and payments, and the message, ready to
  change. Nothing happens until they press the button at the foot.
- **Hear their side.** The person reads the message in My account, under Warnings, and answers there. For
  a child, their parents or guardians do. Staff answer on the person's page.
- **Take it back.** The hold ends, payments start again and a fee comes off. When another suspension or
  hold still stands, nothing starts until that is over, and the message says so. Bookings that still have a
  place are booked again, and staff see which don't.
- **Add a set fee.** Staff pick it, say for how long where it goes by the minute, and add a note. The
  person is emailed, and it is on their next payment.
- **End a membership.** From today or a later day. Staff choose what is paid back, which waits in
  Approvals like any refund.

## What is built

All of the above, on the pretend payment provider only. A business starts with three steps (warn, warn,
suspended for 2 weeks), no set fees, and payments stopped while someone is suspended. A business should
ask a lawyer before it sets fees or charges someone while they are suspended. Not built: a suspension from
one location only, and the message as a text or a phone alert. Nothing gives a warning or a fee by itself:
a person always presses for it.


## Reference

Generated from the code:

- [Operations](/capabilities/warnings/operations/)
- [Permissions](/capabilities/warnings/permissions/)
- [Behaviours](/capabilities/warnings/behaviours/)
- [Screens](/capabilities/warnings/screens/)
- [Decisions](/capabilities/warnings/decisions/)

The specification is stage 180's, [180-warnings-suspensions-and-set-fees.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/180-warnings-suspensions-and-set-fees.md).

This page is [warnings/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/warnings/docs/overview.md), written by hand beside the code.
