---
title: "Getting in"
description: "Whether a person may come in now, the door code on their phone, the check-in tablet, and one record of every visit."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Whether a person may come in now, the door code on their phone, the check-in tablet, and one record of every visit.


## What it is for

A person opens the app outside the door and presses Get in. If they may come in, they see the door
code. If not, they read why and what to do about it. The front desk and a check-in tablet ask the
same question, and each person who comes in leaves one visit.

## Concepts

- **Visit**: one record of a person coming in: when, how, and the booking they came for if there was
  one. Two signs of the same person within three hours are one visit.
- **Door code**: what people press on the keypad. One for each location, kept encrypted.
- **When a plan gets in**: any time the business is open, when someone is on, set hours, only for
  their bookings, or never; and whether it does when nobody is on.
- **Nobody is on**: outside the staffed hours. For the code, staffed hours that are not set count as
  nobody on.
- **Reason**: the one thing that stops someone now, with a sentence and a step that fixes it.

## How the pieces fit

- `core_visit` holds visits, `core_door` how people get in at a location, `core_door_plan` when each
  plan does, and `core_door_event` who saw the code and who was stopped, for 90 days.
- One function answers for the phone, the tablet and staff. It uses the
  [holds](/capabilities/on-hold/), the opening hours, the plans a person holds, the documents due and
  money owed.
- An object says which state of its records means the person came with
  [`personRules`](/reference/behaviours/#personrules). Ticking a class is then a visit, and checking in
  ticks the class once its list is open. One the host marks by itself, because nobody did, is no
  visit.
- The code is answered by `door.code.get` and `me.getIn.code` only. Neither is open to an AI, MCP, an
  automation or a pack, and no audit row holds the code.
- The tablet is an enrolled device with the host's own role, and calls `visit.arrive` and nothing
  else.

## Main flows

- **Get in with a code.** The app shows the code for half a minute and asks again. A hold or a new
  code changes what is on the screen without a press.
- **Can't get in.** The app says why and offers the step: pay, sign, add a date of birth, book, or see
  the plans.
- **At the tablet.** The person holds up the code in their app, or types their name and PIN. It
  welcomes them by first name, or asks them to see the desk.
- **At the desk.** Who's in now finds a person and checks them in. Someone who is stopped can be let in
  with a reason, which is kept with the visit.
- **Change the code.** An admin changes it on the door, then in Settings, Getting in. Admins are
  reminded after the weeks the business sets.

## What is built

The operations, Settings, Getting in, the Who's in now screen, Getting in on a person's page, the
check-in tablet on the desk's own address, and the phone block with the button and its screen.
Nothing here opens a door by itself.


## Reference

Generated from the code:

- [Operations](/capabilities/getting-in/operations/)
- [Permissions](/capabilities/getting-in/permissions/)
- [Behaviours](/capabilities/getting-in/behaviours/)
- [Screens](/capabilities/getting-in/screens/)
- [Decisions](/capabilities/getting-in/decisions/)

The specification is stage 169's, [169-getting-in.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/169-getting-in.md).

This page is [door/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/door/docs/overview.md), written by hand beside the code.
