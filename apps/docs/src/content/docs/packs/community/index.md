---
title: "Community"
description: "People and the business post, like and comment, to everyone or to one group, and a group can chat. Anything reported is hidden until someone on the team looks. People's posts and chats are switched off until the business turns them on. It runs challenges too, such as 20 classes in 8 weeks."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

People and the business post, like and comment, to everyone or to one group, and a group can chat. Anything reported is hidden until someone on the team looks. People's posts and chats are switched off until the business turns them on. It runs challenges too, such as 20 classes in 8 weeks.


## What it is for

Community gives a business's customers a place to talk to each other in its own app: a gym's
members after a class, a club's Saturday runners. The business posts there too. People see each other
by first name, last initial and the picture they chose, never a record, an email address or a number.

It requires no other pack. With Content installed, the business's news is in the same list. With
Bookings, a group can fill with whoever books a class type, and a class shows who's going.

## Concepts

- **Post** (`community.post`): up to 2,000 letters and four photos, to everyone or to one group, by a
  person or by the business. The business can write one for later, and pin one until a day.
- **Comment** (`community.comment`) and **like** (`community.like`): under a post. A person has one
  like on a post, however often they press.
- **Group** (`community.group`): a name, who runs it, and who is in it: everyone, whoever joins, or
  the people staff add and the people who book a class type.
- **Chat**: a group can have one, which the business turns on for it. A **message**
  (`community.message`) is words, a photo, or both, and can answer another. How far each person has
  read, and which alerts they want, is a **chat mark** (`community.chatmark`).
- **Report** (`community.report`): one person's report of one post, comment or message, with why. It is open
  until someone on the team answers it.
- **Block** (`community.block`): neither person sees the other's posts and comments.
- **What others see**: where a person chose to be shown by picture and short name: on class lists, on
  challenge boards, in shout-outs. All three start off, and only they can turn one on.
- **Challenge** (`community.challenge`): what counts, how many, from a day to a day, who can join, what
  it costs and what whoever makes it gets. A draft until it is put on Home.
- **Entry** (`community.entry`): one person's place in a challenge. How they are doing isn't on it:
  the host counts that each time (ADR 2440).
- **Log** (`community.log`): a number someone added themselves, or a count staff put right, with why.
- **To check**: what has an open report, what was removed whose author asked for another look, and
  each photo someone in it asked to be taken down, whichever pack's record it is on.

## How the pieces fit

- **The host decides who sees what** (ADR 2090). Each read of a post, comment or like passes its
  rule for people in the same circle, so a post to a group cannot be read from outside it by its
  address, a search or an AI.
- **Who takes part.** Someone with a plan or pass that is running, unless the setting is turned
  off. Anyone the business marked as a child reads and posts nothing.
- **One list.** The feed puts the Content pack's News posts, the business's posts and what people
  posted in order of time (ADR 2161). News stays where it is written: change it there and Home
  changes. Pinned posts are on top.
- **Nobody is shown who didn't ask to be** (ADR 2160). A class shows up to five faces and how many
  said yes, never how many are booked. Someone under 18 is never shown, and sees nobody.
- **A report hides.** It hides the post from the person who reported it at once and for good, and
  from everyone after the number of reports in Settings (two unless changed). The person reported
  isn't told who did it.
- **Refused words.** A post holding a word on the starter list, or one the business added, is
  refused before it is posted. A business can allow a word from the starter list.
- **A person answers.** Removing, putting back and pausing are done by a person, never by an AI.
  Each is in the audit log.
- **What counts comes from other packs, if they are on**: classes attended from Bookings, workouts and
  test results from Programs. Visits, and numbers people add, need no pack. Body weight and body fat
  never count.
- **Challenges are on whether or not people's posts are.** Its group's posts are the business's.
  Its people are put in the group as they join and taken out as they leave; for a child, their parent
  is. The group can chat too, once chats are on.
- **The business's own posts** show whether or not customers' posts are on, and no number of
  reports hides them. A report of one still waits under To check.
- **A group's chat has the readers of its posts** (ADR 2190). Anyone may leave a chat, unless the
  group is everyone's: then they can turn its alerts off. Turned off, a chat closes for everyone and
  what was said is kept.
- **A child is never in a group** (ADR 2191). Their parent is, and it says which child for. Staff who
  look for a child to add are offered the parents. The chat of a children's class says at the top who
  is in it.
- **Alerts** (ADR 2192) go to whoever can read the message, as each person chose for that chat. An
  alert has the chat's name and who wrote, never what they said.

## Main flows

- **The business posts.** Under Community, Your posts: the words, photos, who sees it, now or at a
  time, and until which day it stays on top. A post nobody has read yet can move to another time;
  any of them can have its words changed or be taken down.
- **Post.** The first time, someone reads the house rules. After that a post shows at once, with
  Undo for ten seconds. They can delete their own at any time.
- **Chat.** Someone opens a group's chat and writes. It shows at once, waits on their phone with no
  signal, and is sent once. They can take it back: the chat then says a message was deleted. An open
  chat is read again every few seconds.
- **Staff in a chat.** Community, Chats lists every group's chat. Staff write under their first name,
  marked Staff. Anyone who checks reports can remove a message from there.
- **Who is in a group.** On the group's page, staff add someone by name or take them out.
- **Report and answer.** The admins are told something was reported, without the words. Under To
  check, someone reads it with what is around it, then removes it, puts it back, or removes it and
  pauses its author for seven days.
- **A photo someone wants down.** It is hidden from everyone at once. Under To check, someone who
  holds `photos:check` looks at it, then puts it back or deletes it for good. The post stays.
- **Ask again.** Someone whose post was removed is told so in one line and can ask once for
  another look.
- **Run a challenge.** Under Community, Challenges: set it up beside what people will see, and put it on
  Home. A person joins with one press, by card in the app where it costs something. What they did in
  its days before joining counts.
- **Finish one.** The page of who is in it lists who made it. Someone looks, then presses Give, once for
  each person. Credit goes on their account; a product or an entry in a draw is written down as given.
  The shout-out names only those who said yes, and someone posts it. One that is over can't be called
  off.
- **A milestone's shout-out.** Where Rewards in Settings has milestones with a shout-out, Home says
  "100 visits. Well done, Aroha N!" within the hour, in the day (ADR 2493). Only for someone who
  said yes to shout-outs in What others see and is 18 or over; everybody else is told privately.
- **Leave.** Access ends the day a plan or pass ends. Posts stay until their author deletes them;
  erasing a person removes theirs.

## Before you turn it on

Have a lawyer look at two things first: the age people can join in from, and who answers for what
people post. The setting says so, and it is off in every product. Chats, deleting old messages and
photos in a children's chat each have their own switch and their own warning, and start off too.

## Taking a chat out

Open Messages in the admin, filter by the group and export it as a file. It holds the messages of a
chat that is closed too.

## What is built

Built (stages 149, 156, 159 and 184): the objects above, the tools, the notices to admins, the app's feed
with news, photos, groups, reporting and blocking, group chats, What others see, challenges with their board, and the staff
screens To check, Challenges, Your posts, Chats, who is in a group and Community settings. The app opens on the
last posts it read when there is no signal.

Not built, and why:

- **An age rule of the business's own.** The host's age for a child is used. Someone whose age isn't
  known counts as an adult.
- **A challenge a parent joins for their child, or on the website.** Someone joins their own, in the
  app; staff can add anyone.
- **One person messaging another**: left out on purpose. A chat with the business, and a private one
  with whoever looks after you, are the platform's (stage 85), beside the groups on the same screen.
- **A photo from staff** in a chat.
- **Telling everyone who may check.** Notices go to the admins; an automation cannot yet address
  everyone who holds a permission.


## Reference

Generated from the code:

- [Data model](/packs/community/data-model/)
- [Operations and tools](/packs/community/tools/)
- [Permissions and roles](/packs/community/permissions/)
- [Screens](/packs/community/screens/)
- [Messages](/packs/community/messages/)
- [Settings](/packs/community/settings/)
- [Decisions](/packs/community/decisions/)

The specification is stage 184's, [184-challenges.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/184-challenges.md).

This page is [community/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/community/docs/overview.md), written by hand beside the code.
