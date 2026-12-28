---
title: "Levels and skills"
description: "Levels in order (belts, swim levels, beginner to advanced) or one skill such as an induction or a licence. Staff tick skills and move people up, and each person, or a child's parent, sees where they are and what is left."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Levels in order (belts, swim levels, beginner to advanced) or one skill such as an induction or a licence. Staff tick skills and move people up, and each person, or a child's parent, sees where they are and what is left.


## What it is for

A business that teaches, or that lets people do something only once they are able to, keeps one list
of levels and skills. A martial arts gym sets up its belts, a swim school its levels, a climbing
gym a lead pass, a trades business the licence each worker holds. Staff tick skills as people show
them and move people up. Each person sees where they are and what is left.

It requires no other pack. Beside Bookings it also counts the classes a person attended.

## Concepts

- **Set** (`levels.set`): one entry of the list. It is levels in order, or one skill on its own. It
  holds the name, whether its levels are drawn as belts or coloured marks, whether parents see it
  and, beside Bookings, the class types it is for.
- **Level** (`levels.level`): one level of a set, with its name, colour and place in the order. What
  it takes is any of: skills to tick, classes attended at the level before, and time spent at the
  level before, in weeks or months. It says who moves people up to it: staff at any time, staff at
  a grading, or nobody, because it happens by itself.
- **Skill** (`levels.skill`): something a person can do, in a level or as the one skill of its set.
  It may have a video, may run out after a number of months and, beside Bookings, may be done by
  itself after a number of classes, or after the one to one that gives it (an assessment). Beside Bookings it says where people get it: a class type, a
  one to one, or, with neither, they ask at the desk.
- **Standing** (`levels.standing`): that a person reached a level, since when and by whom. A
  person's level is the highest one they hold.
- **Done** (`levels.done`): that a person has a skill, when, by whom, and the day it runs out.
- **Ready**: everything the next level takes is done. Someone is never ready for a level that asks
  for nothing: staff give it.
- **Grading** (`levels.grading`): beside Ticketing, an event people are passed at. It names the set
  and which of its levels, and whether only the invited can book or everybody can.
- **Invitation** (`levels.invitation`): that a person was invited to a grading, for one level:
  invited, not this time, or taken back.
- **Result** (`levels.result`): passed or not yet, for one level, with the day, who said so, a staff
  note and a note the person can read.
- **Certificate**: what a level reached here says, where its set gives them. It is read from the
  standing each time it is opened, with the name the person has today, and saved as a PDF.

## How the pieces fit

- **History is kept.** A standing or a tick is made or undone, and is never rewritten. An undone
  record stays, and so does one replaced after it ran out.
- **Classes are counted each time they are asked for**, from Bookings' attended marks. A class
  counts on its own local day, when that is later than the day the person reached their level. A
  mark taken back stops counting at once.
- **A skill that runs out** counts up to the day before that date, by the business's calendar.
- **Who reads what.** Staff with `levels:coach` read everyone. A person reads their own. A parent
  reads their child's where the set says parents see it, through the family link's
  [`guardians.when`](/reference/behaviours/). Nobody else's is ever sent.
- **Who changes what.** `levels:coach` ticks and moves. `levels:setup` sets levels up, and an AI's
  call to do so waits for a person.
- **Without Bookings** the part that counts classes is off: its fields, its screen on a class and
  its automation are not there, and levels are reached by skills and time.
- **Something can need it first.** A class type, a one to one, a plan, a pass or the door can ask for a
  level (or higher) or a skill ([`needed`](/reference/behaviours/#needed)). The host refuses whoever
  hasn't it, and says where to get it. While something needs a level, a skill or a set, it can't be
  removed, and the refusal names what needs it.
- **An event only the invited can book needs the invitation.** The host refuses anybody else, on
  every screen and through an assistant. Staff can book them anyway, with a reason.
- **A result is given once.** The same one twice changes nothing, the other replaces it, and undoing
  it takes back only the level it gave.
- **People are told two minutes after**, and only if the invitation or the result still stands. A not
  yet is told only when its note is shared. A note first shared later is sent once. A result from over a month ago isn't told.
- **Other packs ask `holds`**: does this person have this level or higher, and no higher than
  another, or this skill, today?

## Main flows

1. **Set levels up.** In Settings, Levels and skills, start from Belts, Swim levels, Beginner to
   advanced or One skill. Each opens filled in. Name it, open each level, add its skills and say
   what else it takes. `save` keeps the whole set at once.
2. **Tick a skill.** On a class, open Levels beside its list. People are grouped by level, each
   with what they have towards the next and "Ready" when it is all done. Open one and press a skill
   to tick it. Undo takes it back.
3. **Move someone up.** Press Move up. Staff may move someone who is not ready: the screen says
   what is not done. They may also mark a skill as learned elsewhere.
4. **Give a first level.** On Levels, press Add a person, find them by name and start them.
5. **See your own.** In My account, on the website and in the app, a person sees each level they are
   at, since when, and what is left. A parent sees each child by name.
6. **Hold a grading.** Open an event's Grading tab and choose the set and levels. Press "Invite" for
   everybody who is ready, or add a person by name. They or their parents are told, and book it or
   press "Not this time". A fee is an ordinary ticket price.
7. **Pass people.** On the day press Pass or Not yet beside each name. A pass gives the level and shows
   "Leo passed!", with Undo. Somebody who missed the day is passed from their own page.
8. **Keep the certificate.** After a pass the person or their parent opens it, saves it, and sees the
   classes the new level opens.

## What is built

The eight objects, the staff screens (set-up, a class's levels, everyone at a level, one person with
their history, an event's Grading tab), My account's section on the web and in the app with a part
for an app's Training tab, and the tools and automations listed on this page.

A starter course needs nothing of its own: a skill done by itself after so many classes, which the group classes
need, and a pass that pays for the starter classes (stage 187).

The set says who invites people (staff to start, or by itself as soon as they are ready) and whether
there is a certificate (off to start). Judges and scores, and results over a season, are not built.


## Reference

Generated from the code:

- [Data model](/packs/levels/data-model/)
- [Operations and tools](/packs/levels/tools/)
- [Permissions and roles](/packs/levels/permissions/)
- [Screens](/packs/levels/screens/)
- [Messages](/packs/levels/messages/)
- [Settings](/packs/levels/settings/)
- [Decisions](/packs/levels/decisions/)

The specification is stage 147's, [147-levels-and-skills.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/147-levels-and-skills.md).

This page is [levels/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/levels/docs/overview.md), written by hand beside the code.
