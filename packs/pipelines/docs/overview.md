---
title: Pipelines
summary: Boards a business names itself, with a card for each person that moves by hand, by a booking or by a check-in, the sources people arrive from, and follow-ups on each step.
stage: 103
spec: docs/stages/103-pipelines-follow-ups-and-campaigns.md
adrs: [0100, 0502, 1020, 1370]
---

## What it is for

Pipelines keeps track of the people a business is talking to before they buy, and the ones it
wants back. A gym has a board of enquiries: someone asks about joining, is called, books a free
trial, comes to it and joins or does not. An online coach has a board from first enquiry to
signed up. The business names its own pipelines and steps.

It requires no other pack. Beside Bookings a class booking or a check-in moves a card; beside
Memberships a new membership, a pass or a membership ending does.

## Concepts

- **Pipeline** (`pipelines.pipeline`): a board. Its name, its place in the list and who new cards
  go to.
- **Step** (`pipelines.step`): a column of a pipeline, or one of the places a card ends (**Done**
  or **Dropped**). Each says what moves a card there (**by hand**, a trial class booked, a trial
  class attended, any class booked, an appointment booked, a membership or pass started, a
  membership ended) and after how many days without contact a card on it is **quiet**.
- **Card** (`pipelines.card`): one person on one pipeline. Its step, who looks after it, where
  the person came from, the last note, when it reached its step, what moved it there and when a
  staff member last made contact. A person has one card per pipeline; a card that ended and
  comes back to a step starts a new **round**.
- **Source** (`pipelines.source`): how a person arrived (a website form, a walk-in, a phone
  call), whether staff add people from it or they arrive by themselves, and the step a new person
  from it starts on. A person's sources are kept on the person.

## How the pieces fit

- The host's stage behaviour (ADR 0100) keeps a card's status (open, done, dropped) and its
  closed date, and posts every move on the card and on the person.
- The host refuses a second card for the same person on the same pipeline (ADR 0502). Adding an
  enquiry for someone already on the board moves the card they have.
- A new person is added with their card in one write, after the host's duplicate check: an email
  someone already holds is that person, and someone who may already be on file is shown before a
  second record is made.
- What a step sends is not in this pack. A step's follow-ups (texts and staff tasks) are the
  host's: a person saves them, the host sends them, and the host decides who may be texted (ADR
  1370). The pack only tells the host which card reached which step, and that a card ended.
- A card only moves forward by itself. Something that happens to a person moves their open card
  to the next step that names it. It starts a card only on a pipeline whose first step names it,
  and brings back a card that ended only to that first step.
- A card is quiet when its step's days have passed since the latest of: it reached the step, a
  staff member logged a call, an email or a message, a staff member sent a text, or the person
  replied. A follow-up the host sent by itself does not count. Nothing moves or is sent because a
  card is quiet.

## Main flows

1. **An enquiry comes in.** Staff add the person with a first name and one way to reach them (a
   mobile, an email or an Instagram name), pick the source, and the card starts on the source's
   step. The step's follow-ups are lined up.
2. **Staff work the card.** They call or text, log the contact, add a note, change who looks
   after it and move it on. Each move stops what was still due from the step it left.
3. **A booking moves it.** The person books a class: the card moves to the step that waits for a
   trial booking. They are ticked off at the class: it moves to the step that waits for that.
4. **It ends.** They start a membership and the card ends as Done, or staff move it to Dropped.
   Follow-ups stop.
5. **They come back.** A second enquiry puts the same card back on a step, with its history, and
   the step's follow-ups go again.

## What is built

- The four objects, the one-card rule and a person's sources.
- Tools: `pipelines` and `board` (reads), `card`, `cardAdd`, `cardMove`, `cardUpdate`,
  `contactLog`, `pipelineSave`, `sources`, `sourceSave` and `audience` (who a campaign would go
  to).
- Automations: `cardAdded` and `cardMoved` keep the host's follow-ups in step with a card
  however it was written; `classBooked`, `classAttended` and `appointmentBooked` wait for
  Bookings; `membershipStarted`, `passBought` and `membershipEnded` wait for Memberships.
- Starter pipelines a business can begin from: enquiries, online coaching, win back and member
  check-ins.

Not built: a reply moving a card, pipelines only some roles can see, and connecting an outside
source.
