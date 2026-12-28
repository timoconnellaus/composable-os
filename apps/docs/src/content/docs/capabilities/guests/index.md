---
title: "Guests"
description: "A member brings a friend to a class, a room or a visit, and the friend signs on a page of their own first."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

A member brings a friend to a class, a room or a visit, and the friend signs on a page of their own first.


## What it is for

A member brings a friend. The business says how many at a time, how often the same person can come, how
young they may be, which plans get free ones and what it costs after that. The friend opens a link, says who
they are and signs before they arrive.

## Concepts

- **Guest visit**: one person brought once, to a class, to a room the member booked, or for a day with nothing
  booked.
- **The same person**: the same email address, the same mobile, or the same name and date of birth, whoever
  brings them.
- **Limits**: a calendar month, 12 months, or ever. A class type or a room can have its own as well.
- **Free ones**: so many each month or year for whoever holds a plan. They start again on the first and never
  add up.
- **Their link**: a page for one visit. Emailed when there is an address, else given to the member to pass on.

## How the pieces fit

- `core_guest_visit` holds each visit, with what it cost and what was typed. `core_guest_mail` holds the host's
  own emails about it.
- An object is open to guests with the [`guests`](/reference/behaviours/#guests) behaviour: a place of
  their own (`own`), or one inside the member's booking (`inside`).
- One module judges for the app, the desk, the friend's page and the door. A refusal names the rule and says
  what to do. Staff may let a guest past any rule but a hold, with a reason.
- Guests are booked one at a time and counted again as they are saved, so a last visit is given once.
- [Getting in](/capabilities/getting-in/) asks for a guest whether the member is in, and
  [Agreements](/capabilities/agreements/) says what they sign.

## Main flows

- **Bring someone.** The member picks a class, a room or a day, types a name and a mobile, and reads what
  it costs. Both places are booked, or neither.
- **On the friend's page.** They give their name, email and date of birth, and whom to call in an emergency
  where the business asks its members. They sign, and see where to go and how to
  get in. The door code shows on a press, while they may come in.
- **At the desk.** Who's in now lists guests today, with who brings them, what is left to sign and when to check
  an ID. Staff can bring a guest for a member.
- **The member can't come.** The guest's place goes with theirs, and the guest is told. What the visit took
  comes back. They read so before they cancel or change.
- **Nobody came in time.** Where the business gives late places away, a guest's goes as well. The guest and
  the member are told, and "Let in" on the class list puts the visit on again.
- **The member is stopped.** Somebody on hold, suspended or paused brings nobody, and the door stops a guest
  they had booked before.
- **The class is moved.** The visit follows it: the door, the link and the charge go by the new time.
- **Afterwards.** Two hours after it ends a visit is settled. A price goes on the member's next payment, once,
  if the guest came.

## What is built

The operations, Settings, Guests, the friend's page, "Bring someone" and "Bring a friend" for the phone
app and the website, Guests today on Who's in now, and guests on a person's page and a class list.


## Reference

Generated from the code:

- [Operations](/capabilities/guests/operations/)
- [Permissions](/capabilities/guests/permissions/)
- [Behaviours](/capabilities/guests/behaviours/)
- [Screens](/capabilities/guests/screens/)
- [Decisions](/capabilities/guests/decisions/)

The specification is stage 181's, [181-members-bring-a-guest.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/181-members-bring-a-guest.md).

This page is [guests/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/guests/docs/overview.md), written by hand beside the code.
