---
title: "On hold"
description: "One way to stop a person booking or coming in, with a reason they can read and an end; and what one person can book."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

One way to stop a person booking or coming in, with a reason they can read and an end; and what one person can book.


## What it is for

A business sometimes has to stop a person booking: it wants to talk to them first, or money is owed.
Staff put them on hold from their page, until a day or until staff end it. The person reads
one sentence wherever they try to book: until when, why, and what to do. They can still open their
account, pay and read messages.

A business can also limit what one person can book, without changing their membership or what they
pay: only some kinds of class, or only some hours.

## Concepts

- **Hold**: what it stops (booking, coming in, or both), from when and until when, the words the
  person reads and a private note. Several can be live, and the latest end wins.
- **Reason the host works out**: money owed for more days than the business sets. It has no end
  date: it is over once it is paid. Off to start.
- **Booking limit**: only these things, only these hours, or both, until a day. The person reads
  "Talk to the desk before you book this one."
- **Book anyway**: a person on the staff books someone the host refused, with a reason that is
  kept on the booking. A customer, an AI and an automation can't.
- **The permission `people:hold`**: held by admins and given to others one by one. It puts on hold,
  ends, limits, and reads why and the private note. Other staff see that someone is on hold and until
  when.

## How the pieces fit

- `core_person_stop` holds the holds and `core_person_limit` the one limit of a person.
- `personMay` answers from them and the clock whenever it is asked, so a hold ends on its minute with
  no job.
- An object says its records book a person with
  [`personRules`](/reference/behaviours/#personrules). The host asks before one is made, for the
  person, a parent, staff, an AI, a pack and its own moves from a waitlist alike.
- `person.may` tells staff, a pack or an AI that someone is on hold, never why. `person.hold.list`,
  the only answer with the private note, is for a person holding `people:hold`. `me.may` is the
  person's own answer, for themselves or a child linked to them.
- `core_person_stop_mail` holds the two emails, sent by the runner's minute step.

## Main flows

- **Put on hold.** On a person's page, in Bookings, staff choose Put on hold. The page shows what it
  does before it starts: what stops and until when, each booking that would be cancelled, their
  payments, and the email they get, which staff can change.
- **It ends.** At the start of the day it is until, or when staff press End it now. The person is
  emailed that they can book again, unless something else still stops them.
- **Book anyway.** The front desk shows the sentence in orange. Staff say why and book.
- **Limit what one person can book.** In the same place staff choose the kinds of class or the
  hours, and until when.
- **Money owed.** Settings → Orders turns it on and sets after how many days.

## What is built

Holds, limits, money owed, the emails, the staff's screens, and the check on Bookings' classes,
one-to-one sessions, drop-ins, moves and waitlists. The door does not ask yet.


## Reference

Generated from the code:

- [Operations](/capabilities/on-hold/operations/)
- [Permissions](/capabilities/on-hold/permissions/)
- [Behaviours](/capabilities/on-hold/behaviours/)
- [Screens](/capabilities/on-hold/screens/)
- [Decisions](/capabilities/on-hold/decisions/)

The specification is stage 146's, [146-on-hold.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/146-on-hold.md).

This page is [person-stops/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/person-stops/docs/overview.md), written by hand beside the code.
