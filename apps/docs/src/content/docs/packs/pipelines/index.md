---
title: "Pipelines"
description: "Boards a business names itself, with a card for each person that moves by hand or when something another pack records happens to them, the sources people arrive from, and follow-ups on each step."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Boards a business names itself, with a card for each person that moves by hand or when something another pack records happens to them, the sources people arrive from, and follow-ups on each step.


## What it is for

Pipelines keeps track of the people a business is talking to before they buy, and the ones it
wants back. A gym has a board of enquiries: someone asks about joining, is called, books a free
trial, comes to it and joins or does not. An online coach has a board from first enquiry to
signed up. The business names its own pipelines and steps.

It requires no other pack and names none. Any installed pack that declares a journey signal (a
class booked, a membership started, a quote accepted) can move a card. The boards, sources and
words a business starts with come from its product's setup, and the business changes them.

## Concepts

- **Pipeline** (`pipelines.pipeline`): a board. Its name, its place in the list, who new cards
  go to, and whether it has a card for each person or a card for each record (`oneCardFor`),
  chosen when it is made. A board of quotes has a card for each quote.
- **Step** (`pipelines.step`): a column of a pipeline, or one of the places a card ends (**Done**
  or **Dropped**). Each says what moves a card there (by hand, or one of the business's
  **moves**) and after how many days without contact a card on it is **quiet**.
- **Move** (`pipelines.move`): something that moves a card by itself, named in the business's
  words ("when they book a free trial class"), and the journey signals that count as it.
- **Template** (`pipelines.template`): a pipeline to start from, with its steps, endings and
  follow-ups. Making a pipeline from one copies it; the pipeline is then the business's.
- **Card** (`pipelines.card`): one person on one pipeline. Its step, who looks after it, where
  the person came from, the last note, when it reached its step, what moved it there and when a
  staff member last made contact. A person has one card per pipeline (or one for each record,
  where the pipeline says so); a card that ended and comes back to a step starts a new **round**.
- **Source** (`pipelines.source`): how a person arrived (a website form, a walk-in, a phone
  call), whether staff add people from it or they arrive by themselves, and the step a new person
  from it starts on. A person's sources are kept on the person.

## How the pieces fit

- The host's stage behaviour (ADR 0100) keeps a card's status (open, done, dropped) and its
  closed date, and posts every move on the card and on the person.
- The host refuses a second card for the same person on the same pipeline (ADR 0502). Adding an
  enquiry for someone already on the board moves the card they have.
- On a pipeline with a card for each record, what happens to a record moves that record's card
  only. Cards arrive by themselves; none is added by hand. A record that takes another's place (a
  revised quote) takes its card too, which starts over. The card says what the record is about (the
  job a quote prices) and its amount, which the host answers for any record (`record.brief`). Open,
  it also says the record's number, the appointment coming up and who goes, or the last record it
  came from and what was paid, where the pack that keeps the record declares them (ADR 1870).
- A pipeline is saved whole: its steps, what moves a card to each and its follow-ups under one
  button. Taking out a step that has cards asks which step they move to first.
- A new person is added with their card in one write, after the host's duplicate check: an email
  someone already holds is that person, and someone who may already be on file is shown before a
  second record is made.
- What a step sends is not in this pack. A step's follow-ups (texts and staff tasks) are the
  host's: a person saves them, the host sends them, and the host decides who may be texted (ADR
  1370). The pack only tells the host which card reached which step, and that a card ended.
- A follow-up can wait up to 90 days, so a pipeline can look after somebody's first weeks: a membership
  starting puts them on it, and leaving stops what is left.
- A form of the kind enquiry, and a first chat from somebody who hasn't joined, can each start a card. The same
  form sent twice makes one.
- A step's text can hold a detail of the record that brought the card there (the type of service
  that is due), where the pack that keeps the record offers one. The host fills it as the text is
  sent. It can also hold the page where a customer books (`{booking link}`), once the business has
  set it in Settings, Messages. With nothing to fill a detail, the text is not sent and
  Follow-ups says why.
- A card and the Follow-ups list show a follow-up's words as the person will get them, and name a
  detail that is missing. One that was sent shows the text that went.
- A card only moves forward by itself. Something that happens to a person moves their open card
  to the next step that names it. It starts a card only on a pipeline whose first step names it,
  and brings back a card that ended only to that first step. Where a later step waits for only
  some of what the first one waits for, this among it, the card starts on that later step.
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
3. **Something happens.** In a gym the person books a class: the card moves to the step that
   waits for a trial booking. They are ticked off at the class: it moves to the step that waits
   for that. In a trade a quote is accepted and the card ends as Done.
4. **It ends.** They start a membership and the card ends as Done, or staff move it to Dropped.
   Follow-ups stop.
5. **They come back.** A second enquiry puts the same card back on a step, with its history, and
   the step's follow-ups go again.
6. **A campaign.** Staff choose a pipeline and a step, write one text and check each person: who
   it goes to, who is in a conversation already and who is left out with why. It goes only to
   people who said yes to offers by text and have not had the week's texts.
7. **Someone says no.** On any form, signed in or not, or to staff: their marketing texts leave the
   queue at once and are listed under Not sent, with where the no came from. The card shows it too.

## What is built

- The six objects, the one-card rule and a person's sources.
- Tools: `pipelines` and `board` (reads), `card`, `cardAdd`, `cardMove`, `cardUpdate`,
  `contactLog`, `pipelineSave`, `sources`, `sourceSave`, `moves`, `moveSave`, `moveRemove`,
  `templates` and `audience` (who a campaign would go to).
- Automations: `cardAdded` and `cardMoved` keep the host's follow-ups in step with a card
  however it was written; `signalled` moves a card when a journey signal a move names is
  recorded for its person.
- Words a product replaces (`words.ts`): the board's title, the new-card button, the names of the
  endings, what a person is called ("customer"), what offers are called ("marketing"), the offers
  question with its two answers, and the line about terms.

- Screens: the board, Pipeline settings, Follow-ups and Campaigns.

Who gets a step's first text without a yes to offers by text: only a new person a staff member
adds as an enquiry, in the card's first round. Someone already on file, a card another pack's
event made and a card that came back all need a yes; a person who said no and a child never get
it. Deleting a card stops everything lined up for it.

Not built: an email campaign, a reply moving a card, pipelines only some roles can see, and connecting an outside
source.


## Reference

Generated from the code:

- [Data model](/packs/pipelines/data-model/)
- [Operations and tools](/packs/pipelines/tools/)
- [Permissions and roles](/packs/pipelines/permissions/)
- [Screens](/packs/pipelines/screens/)
- [Messages](/packs/pipelines/messages/)
- [Settings](/packs/pipelines/settings/)
- [Decisions](/packs/pipelines/decisions/)

The specification is stage 103's, [103-pipelines-follow-ups-and-campaigns.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/103-pipelines-follow-ups-and-campaigns.md).

This page is [pipelines/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/pipelines/docs/overview.md), written by hand beside the code.
