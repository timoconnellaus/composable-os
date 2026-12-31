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
- **Linked door**: a door that opens by itself for a person who may come in, through the business's lock
  company. Off until a person says that people can always get out.
- **Card, fob or own code**: what a person holds that opens a linked door. Stopped at once when it is lost.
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
- `core_linked_door` holds the doors, `core_door_key` people's cards and codes, `core_door_entry` what each
  door has been told, and `core_linked_door_event` what happened there, for 90 days.
- A door works with no internet, so it is told ahead: the same question is asked for each moment of the next
  three days when its answer could change. Something that changes the answer reaches the door within a
  minute. A door the host can't reach carries on for two days, and staff see since when.
- `me.door.open`, `door.open` and everything that sets up a door or a card take a person. None is open to an
  AI, MCP, an automation or a pack.
- The tablet is an enrolled device with the host's own role, and calls `visit.arrive` and nothing
  else.

## Main flows

- **Get in with a code.** The app shows the code for half a minute and asks again. A hold or a new
  code changes what is on the screen without a press.
- **Can't get in.** The app says why and offers the step: pay, sign, add a date of birth, book, or see
  the plans.
- **At the tablet.** The person holds up the code in their app, or types their name and PIN. It
  welcomes them by first name, or asks them to see the desk.
- **Open the door.** At a linked door the person presses "Open the door". The app says where the phone is for
  that one press, and the door opens, or it says to move closer, or why they can't come in.
- **With a card, a fob or a code.** The door knows by itself. When it doesn't open it shows a red light, and
  the person's phone says why.
- **More than one came in.** Today shows the door and the time until someone has looked. Nobody is warned by
  it.
- **At the desk.** Who's in now finds a person and checks them in. Someone who is stopped can be let in
  with a reason, which is kept with the visit.
- **Change the code.** An admin changes it on the door, then in Settings, Getting in. Admins are
  reminded after the weeks the business sets.

## What is built

The operations, Settings, Getting in, the Who's in now screen, Getting in on a person's page, the
check-in tablet on the desk's own address, and the phone block with the button and its screen.
Doors in Settings, cards on a person's page, and opening a door from Who's in now. Linked doors run against
a made-up lock company.


## Reference

Generated from the code:

- [Operations](/capabilities/getting-in/operations/)
- [Permissions](/capabilities/getting-in/permissions/)
- [Behaviours](/capabilities/getting-in/behaviours/)
- [Screens](/capabilities/getting-in/screens/)
- [Decisions](/capabilities/getting-in/decisions/)

The specification is stage 169's, [169-getting-in.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/169-getting-in.md).

This page is [door/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/door/docs/overview.md), written by hand beside the code.
