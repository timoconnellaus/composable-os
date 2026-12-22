# Gym CRM mock-ups

Mock-ups only, agreed by the owner on a call on 22 Dec 2026. Nothing here is built and no spec or
ADR has changed. The pages are in `.kim/mockups/gym/crm/`, their recordings' steps in
`.kim/recordings/gym/crm/`, and the scripts that make them in `.kim/walkthrough/gym-crm/`.

## What the owner agreed

1. One list of people that takes leads from anywhere (website form, walk-in, phone call, Instagram
   message, referral), with the source on each person and room for new sources such as Facebook
   lead ads or a phone line.
2. Pipelines each gym makes and names: its own steps and what moves a card. Enquiry to trial is
   one starter among several a gym can change or ignore.
3. Simple campaigns: an email or a text to a filtered group.
4. No deals and no dollar values. Sales hang off plans and memberships.
5. People can book a free trial class online, and the card moves by itself when they book and when
   they turn up. Each gym chooses whether to offer this.
6. Each gym chooses who can see and work each pipeline, coaches included.
7. A person needs a name and any one way to reach them. Duplicates are matched later.
   (Later the same day: a first name, with the last name optional. See Forms below.)

Job title and company are hidden on a gym's people (said to him on the call; no objection).

He asked for gyms in general, not his own, so the mock-ups use two made-up businesses: Ironbark
Strength (a walk-in gym) and Maya Okafor Coaching (online personal training).

## The flows, in the order to show them

| Page | Recordings |
| --- | --- |
| `1-everyone-and-sources` | Add a walk-in · Only an Instagram name · Find people by source · Merge a duplicate · Set up sources |
| `2-set-up-a-pipeline` | Start from a starter · Start blank · Rename and reorder steps · What moves a card · Who can see and work it · Turn free trials off |
| `3-a-walk-in-gym-board` | A free trial moves the card · Open a card · Move a card by hand · New enquiry at the desk · A coach's board · Text an enquiry from the card |
| `4-an-online-pt-board` | Online coaching board · A discovery call moves the card · Client check-ins |
| `5-send-a-campaign` | Text everyone on Enquiries · Who is left out · Email past members · A sent campaign |
| `6-follow-ups-on-a-step` | What each step sends · Add a follow-up text · Add a task for staff · A reply stops the follow-ups · Moving a card on · Sent and coming up · Switch follow-ups on · A card goes quiet · An enquiry says yes to offers |

## Where the agreement differs from stage 82

Stage 82 (`docs/stages/82-rules-automations-pipelines.md`, spec agreed 2026-12-01) is unchanged.
These are the places the mock-ups follow the newer agreement instead.

| Stage 82 says | The mock-ups draw | Agreed point |
| --- | --- | --- |
| The gym product ships two fixed starter pipelines, Check-in and Enquiries (New, Contacted, Trial booked, Joined, Not now) | A gym picks from several starters (Enquiries, Online coaching, Win back, Member check-in) or starts blank, then names and orders every step | 2 |
| Nothing moves a card on its own; an automation adds a card and never moves or closes one | Each step has "A card moves here": when someone moves it, or when the person books a free trial class, comes to it, books any class, books an appointment, starts a membership or buys a pass, has a membership end, or replies | 2, 5 |
| "Trial booked" is a column someone drags a card to | A free trial booked on the website moves the card to Trial booked, and a check-in at the class moves it to Came to trial (a new step) | 5 |
| No free trial booking: a trial is a plan's free days or a pass given by hand | A Free trial page in Member settings: on or off, how many per person, which classes, what contact detail is asked for | 5 |
| Who works a card is its owner; permissions are `pipelines:work` and `pipelines:manage` | Each pipeline says what the front desk and coaches may do: work every card, work their own, see every card, or not see it | 6 |
| An enquiry is a Forms submission; a person exists only with an email address | A person is added with a name and one of mobile, email or Instagram, by hand or from a source, and has no form behind them | 1, 7 |
| The source is a measure on the enquiry form (website, phone, walk-in) | Sources are a list the gym keeps in Member settings: ones that arrive by themselves, ones staff add, ones to connect, and its own; each says where new people start | 1 |
| One-off broadcasts are out of scope (left to stage 36) | Campaigns: who, message, check, send | 3 |
| Pipelines sit under Members as a tab; set-up under Settings → Your business → Members | Pipelines and Campaigns are places in the Members sidebar; set-up is Member settings (Sources, Pipelines, Free trial) | — |

Unchanged from stage 82 and relied on: a card is a person on a pipeline, one open card per person
per pipeline, a person can be on several pipelines, endings close a card (done or dropped), no
money on a card, Deals stays out of the gym, and messages respect who has opted out.

Stage 82's rules, automations, nudges on Today and the At risk starter are not drawn here. The
mock-ups do not replace them; "what moves a card" is narrower than an automation (one trigger, one
move).

## Choices made while drawing, for the owner to judge

1. The list is **Members → Everyone**, not a new "Contacts" entry, so there is one list of people
   and one word for it.
2. A person shows **Status** as "Member: plan" or "pipeline: step". There is no separate "lead"
   state.
3. **Sources** carry where new people start ("Enquiries: New"), so a web form or lead ad needs no
   automation to reach a board.
4. Starters offered: Enquiries, Online coaching, Win back, Member check-in, Blank.
5. A pipeline has **steps** and **where a card ends**, both named by the gym; the word "stage" is
   not used.
6. **One trigger per step**, picked from a fixed list. What happens after a card arrives is the
   step's follow-ups (below), not a second kind of trigger.
7. Access is set **per role** (front desk, coaches), with "work their own cards" for coaches. Not
   per named person.
8. **New cards go to** one person, no one, or the coach of the trial class.
9. Turning free trials off **asks first** and says what changes; the pipeline then says its trial
   steps move no card.
10. A booking is matched to a card by the **same mobile, email or Instagram name**; otherwise a
    new person starts at that step.
11. Possible duplicates are a **link on Everyone**, matched on the same mobile, email or Instagram
    name, merged or kept apart by a person, with undo.
12. A card opens to a **panel about the person** (ways to reach them, step, who looks after them,
    history) with a button to their full page; a move made by a booking is marked in the history.
13. A card can be **dragged** or moved from its panel, with undo.
14. A campaign is three steps, **Who, Message, Check**. Check lists who is left out and why (no
    mobile, asked for no texts, no email, unsubscribed). Sending has no undo, and says so. Since
    22 Dec the Message and Check steps are the shared message writer's (see "The shared message
    writer" below).
15. Campaign filters are membership, pipeline, step and source. Tags, rules and scheduling are left out.
16. The online PT business uses the **same Gym menu** (Classes, Programs and the rest), with only
    its pipelines and sources different.

## Follow-ups on a step (added 22 Dec, after the owner's review)

The owner's gap, in his words: "we haven't really built any automations into it. For example,
like sending a marketing email or whatever happens at different stages." Page
`6-follow-ups-on-a-step` draws the answer.

### How it works

Each step of a pipeline can have a short list of follow-ups: a text, an email or a task for staff,
each sent at once or after a wait, counted from when the card reaches the step. They stop when the
card moves to another step, when the person replies, or when the person asks for no more
messages. The gym sees what is due on each card and on one Follow-ups list for the pipeline, with
what was sent and what was not sent and why.

### What the platform already has, and what would be new

Read from the code and the agreed specs (stage 82, ADRs 0675, 0676, 0678, 0670 and 1020).

| Need | Exists today | New |
| --- | --- | --- |
| Something that runs steps for one person over days | The journey tables and their document (send, wait, task, end), with waits kept as rows. Stage 82 (agreed, steps 4 to 10 not built) widens this into "automations a business edits" | A step's follow-ups are stored as one such automation per step. No second engine |
| Start when a card reaches a step | Stage 82 starts an automation from a signal, a rule, a birthday or an enquiry | A new start: "a card reaches step X of pipeline Y", offered by the Pipelines pack |
| Stop when the card leaves, or the person replies | Stage 82 stops on a signal or a rule | Two new stops: the card leaves the step, and the person replies (a reply to a text reaches the host today through STOP and START only; a reply to an email needs the inbox, stage 36, specced and not built) |
| Text and email | Email and text gatekeepers; routine texts with STOP, START and HELP; the journey document sends email only | A text as a follow-up message |
| A task for staff | Tasks with an assignee and a due date | "Whoever looks after the card" as the assignee |
| Consent | One register with three purposes; only news and offers needs a recorded yes; every sender asks at the moment of sending and a refusal is final; a stop link in every email and STOP on every text | Nothing. Each follow-up message is marked "about their enquiry" or "news or an offer" and the register decides |
| Quiet hours | One business-wide window, 9 pm to 7 am by default, holding texts and pushes; stage 82 extends it to automation emails | Nothing |
| Not messaging someone twice | A send key per person, step and channel; stage 82's cap of 3 a week and 1 a day across every automation, lowered but never raised, with a late message waiting for the next free day | Campaigns counting toward the same cap (the owner's choice, below) |
| A person in control of the words | A human publishes each version; nothing sends by itself until a human admin switches automatic messages on once, shown every message's words; before that each message is a draft on Today a person sends | Nothing. "Switch follow-ups on" draws that switch |
| Seeing what went and what is due | Stage 82's run log per person (each step: done, waiting, skipped and why) | The Follow-ups list for a pipeline (Coming up, Sent, Not sent) and "Coming up" on the card |
| A card moved by a booking or a check-in | Not in stage 82: there an automation adds a card and never moves one | Already listed as a difference above ("A card moves here") |

### How other products do it

- Gym products (Gymdesk, PushPress Grow, Glofox) send a text or email at once when a lead arrives
  and then run a short cadence, with a staff reminder to call. Gymdesk's stages are New, In
  Conversation, Booked, Contact Later and Cold.
- The larger builders (GoHighLevel, HubSpot workflows) are a canvas of triggers, branches and
  waits. A gym owner needs help to set one up, and HubSpot's workflows do not stop when someone
  replies unless a goal is added.
- HubSpot's sales sequences are the simple shape: a list of timed emails and tasks that ends by
  itself when the person replies or books.

The mock-up takes the sequence shape and hangs it on the step, so the board the gym already made
is the whole flow: there is no canvas and no branching.

Sources: [Gymdesk lead management](https://gymdesk.com/features/lead-management),
[PushPress Grow case study](https://www.pushpress.com/case-studies/crossfit-prescott-valley),
[Glofox on gym CRM systems](https://www.glofox.com/blog/gym-crm-systems/),
[GoHighLevel follow-up system](https://www.gohighlevel.com/post/the-follow-up-system-that-makes-sure-no-lead-gets-ignored),
[HubSpot workflows and sequences](https://blog.hubspot.com/customers/workflows-vs-sequences).

### Each design choice, with the recommended answer

1. **Where it is set up.** On the pipeline, in a Follow-ups tab beside Steps: pick a step, see its
   list. Not a separate Automations screen for this.
2. **What can happen.** Three things only: a text, an email, a task for staff. Each has one "when":
   at once, or after 1 hour, 2 hours, 1 day, 2, 3 or 5 days, or 1 week.
3. **What stops them.** Always: the card moves to another step or ends, and the person asks for no
   more messages. By default, and switchable per step: the person replies. A reply also gives the
   person who looks after the card a task to answer, and the card shows "Replied".
4. **By hand.** On a card, staff can skip one follow-up or stop them all.
5. **Consent.** Changed by the owner on 22 Dec for texts: see "A yes to offers by text". An email is
   "about their enquiry" (goes unless they asked us to stop) or "news or an offer" (goes only with
   a recorded yes). Every text starts with the gym's name and ends with "Reply STOP to stop" (the host's words),
   and every email ends with an unsubscribe link; the gym cannot remove either.
6. **Someone who cannot be reached that way** (no mobile, no email, texts stopped) is skipped for
   that message and listed under Not sent with the reason. Tasks still go to staff.
7. **Quiet hours.** One setting for the business. A text or email due outside them waits for the
   morning. Tasks are not held.
8. **Not twice.** One person gets at most 3 messages a week and 1 a day, follow-ups and campaigns
   counted together (the owner, 22 Dec); one over the limit waits. A follow-up goes once per card: a card moved back to a step does not get that
   step's messages again.
9. **Seeing it.** The card on the board shows its next follow-up; the opened card lists what is
   coming and its history says what went; Follow-ups on the board lists Coming up, Sent and Not
   sent for the whole pipeline.
10. **Off until switched on.** Until an owner switches "Follow-ups send by themselves" on, having
    been shown every message's words, each message waits on Today for a person to press Send.
11. **Endings have no follow-ups.** Joined is the membership's own welcome; winning someone back
    is its own pipeline (the Win back starter), started when a membership ends.
12. **Starters come with follow-ups filled in**, which the gym changes or removes.
13. **Class reminders stay where they are**: a booked trial class gets the Bookings pack's own
    confirmation and reminder, so Trial booked ships with no follow-ups.

### What the owner has answered (22 Dec, 12:27 to 12:29pm, on the TV)

He watched and approved three recordings: "What each step sends", "A reply stops the follow-ups"
and "Switch follow-ups on". He has not watched the other four ("Add a follow-up text", "Add a task
for staff", "Moving a card on", "Sent and coming up"). He also approved the shared message writer,
and later the same day "Text an enquiry from the card".

Decided by the owner:

1. **A reply stops the rest by default, and a gym can switch that off for any step.** As drawn:
   the "The person replies" switch under "These stop when", on for every step.
2. **One weekly limit per person, shared by follow-ups and campaigns.** As drawn on Message
   settings. The campaign's Check step does not yet show who is over the limit.

3. **A quiet card stands out; nothing moves by itself.** Asked whether a step needs "move the card
   on after N days with no reply", he agreed to this instead ("Yes, do that"): a card that has gone
   quiet is marked on the board, and only staff move it. Drawn as "Quiet cards" below.

### Quiet cards (added 22 Dec, the owner's decision)

- **Each step has a number of days, or none.** A card on that step with no contact by staff and no
  reply for that long is quiet. It is set per step on the pipeline, under the step's follow-ups:
  never, 1, 2, 3 or 5 days, 1 week or 2 weeks.
- **Defaults for Enquiries:** New 2 days, Contacted 5 days, Trial booked never (the class has a
  date, and its reminders are the Bookings pack's), Came to trial 3 days. Endings are never quiet.
  For Online coaching: Enquiry 3 days, Discovery call booked never, Plan sent 5 days. Client
  check-ins: never.
- **How it looks.** A dashed, heavier edge and a "Quiet 6 days" label on the card, so it does not
  rest on colour. The opened card says since when.
- **What clears it.** A call, text, email or Instagram message from staff, a reply from the person,
  or the card moving to another step.
- **Seeing only those.** A "Quiet" button on the board with the count; pressed, the board shows
  only quiet cards.
- **It sends nothing and moves nothing.**

Choices made here, for the owner to judge:

1. A follow-up sent by itself is not contact, so a new enquiry nobody has spoken to goes quiet even
   while its follow-ups run. Counting them would hide exactly the cards that need a person.
2. The count is whole days since the last contact or move, not working days.
3. Quiet cards are not sorted to the top of a column and raise no task or notice. The label and the
   button are the whole of it.

Drawn on all three boards (`3-a-walk-in-gym-board`, `4-an-online-pt-board`,
`6-follow-ups-on-a-step`); the setting and the recording "A card goes quiet" are on page 6. The
setting belongs with each step on `2-set-up-a-pipeline` too, which is not redrawn.

### A yes to offers by text (added 22 Dec, the owner's decision)

His worry: few people tick an unticked box. What he agreed, and then added ("I want it in the
terms I think too"):

1. **The enquiry form asks one question that must be answered**: "Want free trials and offers by
   text?", with "Yes please" and "No thanks". Neither is chosen for them, and the enquiry goes
   through either way.
2. **Staff can ask the same question** when adding a walk-in or a phone enquiry, or later from the
   person's card, and record the answer with who asked and when. **Not asked is its own state and
   counts as no.**
3. **The terms can carry it too.** The terms accepted for a free trial or a membership can hold a
   line on marketing texts, in the gym's own words, shown as a short summary where they are
   accepted. A No thanks or a STOP always beats the terms.
4. **Without a yes, one text may still go**: the first text to a new enquiry, only to answer it,
   with no offer in it. Every later follow-up text and every campaign text needs the yes.
5. **Each yes is kept with where it came from** (form, staff, terms), the words shown and the time.

**Needs legal advice before it is built or switched on.** Whether accepting terms is enough, on
its own, as consent to marketing texts under Australian spam rules is not settled here. So it is
drawn as a gym setting, **off by default**, and switching it on shows that warning first. The
same advice should cover point 4 (an answer to an enquiry with no yes), as ADR 0675 already says
each business confirms what its purposes need.

How it is drawn:

| Where | What |
| --- | --- |
| `6`, Enquiry form on the website | The question with two answers, required; "Send enquiry" waits for it |
| `6`, a card | "Offers by text": Yes or No thanks with where and when, and the words shown; or Not asked, with "Record answer" |
| `6`, Follow-ups | New's text at once "answers the enquiry: goes without a yes to offers"; every other text is "only to people who said yes to offers by text". Add follow-up says which a new text is. Emails keep "About". |
| `6`, Sent and coming up | Not sent: "Said no to offers by text", "Not asked about offers by text" |
| `6`, Message settings | "Offers by text": the question, and the switch "Accepting the terms counts as a yes" (off), with the gym's line and how it shows where terms are accepted |
| `1` Add person, `3` New enquiry | "Ask:" the question, with Yes please, No thanks and Not asked (the start) |

On what the platform has (ADR 0675, `packages/core/src/contact/register.ts`): the register
`core_contact_choice` already keeps a row per person, channel and scope with when, how, by whom
and the words shown, the latest row in force, and `contactDecision` refuses `news_and_offers`
without a yes. So this is the `news_and_offers` scope on the `text` channel:

- The form's answer is `how: form`; staff's is `staff_on_request`; a STOP is `stop_reply`. All
  exist. A "No thanks" is a row too, so "not asked" is simply no row.
- **New:** a `how` for terms (the register has `checkout`, which is not the same thing), the
  setting that lets terms count, and the rule that a later no or STOP beats an earlier yes from
  terms (the register's "latest row in force" already gives that).
- **New:** follow-up texts after the first move from the `follow_up` purpose, which needs no yes
  today, to `news_and_offers`. That is tighter than ADR 0675 and would be a dated amendment to it.
- **New:** the one answering text needs a purpose of its own or a kind under `account`, so it can
  go without a yes and carry no offer. Nothing checks a text for an offer; the screen tells the
  gym to leave offers out.

Choices made here, for the owner to judge:

1. The question is about texts only. An offer by email still needs its own recorded yes, as today;
   whether the form should ask about both at once was not decided.
2. Recording a yes later does not bring back a follow-up already skipped.
3. The first text on New was reworded to answer only ("One of us will call you today"); the free
   trial link moved to a text two days later, which needs the yes.

Not drawn: the question on the free trial booking form, the terms summary on the page where terms
are accepted (only its preview in settings), and the campaign's Check step leaving out people
without a yes.

### Still open: recommendations, not yet put to the owner

These are this session's recommendations. He has not been asked, and none is his decision.

1. **Stage 82's Automations screen stays beside follow-ups.** Recommended: keep both. Follow-ups
   cover what happens on a board; stage 82's rules and automations (At risk, Welcome, Win-back)
   cover what starts from attendance or payments.

### Not drawn

- The drafts on Today while follow-ups are switched off.
- Editing a follow-up in place (the page adds and removes).
- Follow-ups on the online coaching pipeline (the same screens).

## The shared message writer (taken up 22 Dec)

The owner approved one way to write a text for every product, designed in another session
(branch `timoconnellaus/message-composer`, `.kim/mockups/messages/` and
`.kim/plans/2026-12-22-message-composer.md`). These pages now use it wherever a text is written
or shown:

| Where | What changed |
| --- | --- |
| `5-send-a-campaign`, Message | The text is written in the writer's box (emoji, details such as the first name, saved messages, the count of characters and texts). Beside it the text sits at the end of each person's own conversation, one person at a time. An email is written in the same box. |
| `5-send-a-campaign`, Check | People texted or heard from today or yesterday are listed first as "In a conversation with you now". A row opens that person's conversation with the text in place, and they can be left out. The cost is shown under the text. |
| `5-send-a-campaign`, a sent campaign | The text as it went, and each person's conversation with any reply. |
| `6-follow-ups-on-a-step`, Add follow-up | A text or an email is written in the same box, and shown as someone on that step gets it. A task keeps a plain field. |
| `6-follow-ups-on-a-step`, a card | Text opens the conversation with the person: the follow-ups sent, their replies, and the box to answer. Noah's reply arrives there. Noah's phone shows the same texts from his side. |
| `3-a-walk-in-gym-board` and `4-an-online-pt-board`, a card | Text opens the conversation and no longer only adds a line to the history. A text sent is in the history too. |

What came with it, as the writer has it: a text that is not one person answering another starts
with the gym's name and ends with "Reply STOP to stop"; a text is two parts long at most; the
details offered are first name, next class, my name, gym and two links.

The writer's files are copied, not changed: `message-writer.js` and `message-writer.css` as they
stood in that branch's working folder on 22 Dec (it had changes not yet committed, so they may be
newer than its last commit), its four icons in `message-icons.js`, its campaign styles in
`messages.css`, and its details, saved messages and conversations in `chats.js`. When the branches
meet, these copies give way to the one set of files.

Not drawn here: the Inbox in the sidebar (it is the writer's own first page), the conversation on
a person's full page, and Email and Instagram from a card, which still do nothing.

## Forms: names, and required or optional (added 22 Dec)

Decided by the owner:

1. Wherever a person is added, the form asks **First name** (required) and **Last name**
   (optional), matching the platform's `givenName` and `familyName`. Changed on Add person, New
   enquiry, and the website's free trial and discovery call forms.
2. Every form shows which fields are required and which are optional.

**What the design system has.** Screen standard E2 says "Required fields are marked, and a
disabled Save says what is missing" but not how, and the app marks them three ways today (a red
asterisk, " *" in the label, "(optional)").

**The rule proposed for every product** (to add to E2 when the design is agreed):

- Every field's label is followed by the word **required** or **optional**, in small grey type.
  Words, not an asterisk or a colour, so it needs no legend and reads the same to a screen reader.
  A required input also carries `aria-required`.
- Where one of several fields is enough, the fields sit in one outlined group whose heading says
  **one required** ("Ways to reach them, one required"), and the fields inside carry no mark.
- A disabled Save still says what is missing, in the same words as the labels.
- A control that is not a form field (a filter, a switch that saves at once, a step picker on a
  card) is not marked.

## Not drawn

- Consent kinds for campaigns (news and offers against a follow-up), and quiet hours and the weekly
  limit applied to a campaign (who waits, who is over).
- Connecting Instagram messages or a phone line (only Facebook lead ads is clicked through).
- Adding a source from inside the Add person picker.
- Dark theme and phone-only frames. The pages reflow at 390 wide.
- The member website's own brand on the free trial and discovery call pages.

## How the pages are made

`kit.mjs` reads the gym staff shell and each shared part's own classes from the mock-up pages the
code drew (`design/tools/mockups.mjs`) and writes `kit.js`. `crm.js` draws the parts from those
classes; `crm.css` only places them. The message writer's files are listed under "The shared
message writer". `kim record <page>` re-makes a page's videos from the steps
kept beside them.

## The build (started 22 Dec, branch `timoconnellaus/gym-crm-build`)

The owner approved every screen and said "Yes, build both" (the CRM, and PT and online programs
in another session). The spec is `docs/stages/103-pipelines-follow-ups-and-campaigns.md` and the
decisions are ADR 1370. Nothing is live.

### Where each part is built

| Part | Where |
| --- | --- |
| Pipelines, steps, cards, sources | A new general pack, `packs/pipelines` |
| What moves a card | The pack's automations, one per trigger |
| Follow-ups: the words, the queue, the send | The host (`packages/core/src/follow-ups`), not the pack |
| Campaigns: the words, who got it | The host (`packages/core/src/campaigns`); the pack works out who |
| A yes to offers by text | The consent register, a form question, staff's record |
| Screens | The pack's blocks, with the shared chat for every text |

### Choices made while building

1. **Follow-ups are not stored as journeys.** This plan's table said one journey per step and no
   second engine. The journey engine is not built, sends email only, and needs a person to
   publish each change. Follow-ups are rows with a due time that the minute's step sends; the
   engine can read the same rows when it exists (ADR 1370, decision 5).
2. **A card only moves forward by a trigger**, and a trigger starts a card only on a pipeline's
   first step (decision 3).
3. **"When they reply to a message" is not offered as a trigger yet** (decision 4). A reply still
   stops follow-ups and shows on the card.
4. **Who can see and work a pipeline, per role, is not built** (decision 16). Admins and members
   work every pipeline.
5. **Emails as follow-ups and campaigns are not built.** Texts and tasks are.
6. **A campaign leaves out a person over the weekly limit** and lists them; a follow-up waits.
7. **The time zone branch (`overnight-programs-issues`) is not merged in.** Waits are counted in
   hours from when the card reached the step, quiet hours use the business's existing setting,
   and a quiet card is counted in whole 24 hours.
8. **A campaign is a text only**, to at most 500 people, the first 25 at once and then 50 a
   minute. It is refused in quiet hours, not held. No test send and no price are shown.
9. **The free trial page is not built.** A visitor booking a class free is a price rule the host
   has to hold, with its own review, and the page was not drawn. A class booked any other way
   (the desk, a paid single class) moves the card, and an enquiry form asks the offers question.
10. **Pipeline settings open from a board**, not from Member settings, and an ending says
    whether it is Done or Dropped.

### One CRM for every product (the owner, 22 Dec, after the gym's steps 1 to 6)

Tradies gets the CRM in its first version, and it is this one, set up its own way. A product's
setup is a starting point a business changes, never a lock. What changed in the build:

- What moves a card is a record the business keeps (name, and the events of other packs that
  count as it). The pack names no other pack; any pack's declared event can move a card.
- The pack ships no board, source or starter. The gym's are in the gym product's setup, as
  ordinary records, and reach a gym already running once.
- The pack's screens use neutral words; the gym's words are in the gym product.
- A step's texts are marketing unless a person says they are about the person's own enquiry,
  quote or job. Only a person can say so. STOP and the weekly limit still hold.
- Proved by a test: a second product with its own pack sets up its board, sources and an event
  with no change to the Pipelines pack.

Not built, waiting on the owner: follow-ups by email, to an organisation or later than a week;
more than one card for a person on a board.

### Settled by the owner, 22 Dec, 8:37 pm

The offers question is answered with two buttons, Yes and No, neither chosen beforehand (the
re-recorded "A customer says yes to marketing"): "Looks right". Use it wherever the question is
asked, the free class page included.
