# Stage 103: Pipelines, follow-ups and campaigns

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Pipeline, Step, Card,
Follow-up, Campaign, Source, Quiet card), ADR
[1370](../adr/1370-pipelines-follow-ups-and-campaigns.md) (the decisions this stage builds); ADRs
[1020](../adr/1020-rules-automations-a-business-edits-and-pipelines.md) (stage 82's pipelines,
amended here), [0675](../adr/0675-consent-to-be-contacted.md) and
[0678](../adr/0678-every-sender-asks-the-consent-register.md) (consent),
[0676](../adr/0676-quiet-hours-and-urgent-messages.md) (quiet hours),
[1320](../adr/1320-a-persons-texts-as-one-history.md) (texts and the message writer),
[0100](../adr/0100-stage-behaviour-and-object-contract-additions.md) (stages), [0720](../adr/0720-the-intake-door-one-public-write.md) (forms); the plan
`.kim/plans/2026-12-22-gym-crm-mockups.md` and the mock-ups it lists; stages
[82](82-rules-automations-pipelines.md) (rules, automations and pipelines) and
[98](98-text-history-and-the-message-writer.md) (texts); code: `packs/pipelines/`,
`packages/core/src/follow-ups/`, `packages/core/src/campaigns/`, `packages/core/src/contact/`,
`packages/core/src/texts/`.

Status: **spec agreed (owner, 2026-12-22).** The owner approved every screen of the mock-ups that
day and asked for the build on a branch, with nothing live until he says so. The choices in the
plan he had not answered are built as it recommends and listed under "Questions for the owner".

## Goal

A gym keeps everyone who has asked about it on boards it names itself. A card moves when the
person books or turns up, and each step can send a text or give staff a task after a wait. A card
nobody has spoken to stands out. The gym can send one text to a filtered group. Every text that
is an offer goes only to people who said yes to offers by text.

## What exists today

Read from this branch at 77016dc2d.

- **Stage 82's Pipelines pack is not built** (its step 3), nor its rules, engine or screens. Its
  measures are (step 1).
- **Texts** (stage 98): `core_text_message` holds every text with its source (`staff`,
  `campaign`, `follow_up`, `program`); `text.send` is a staff member's; replies are kept;
  `text.preview` and the `TextCheck` part are ready for a campaign; the shared chat is
  `blocks/web-conversation`.
- **Consent** (ADR 0675): `core_contact_choice` keeps each choice with when, how, by whom and the
  words shown; `news_and_offers` needs a yes; staff record one with `person.contact.record`.
  `recordFromForm` exists and nothing calls it.
- **People**: first and last name kept apart, phones, emails, social profiles; a person needs a
  name or an email; possible duplicates by the same phone or email, merged by a person.
- **Forms**: a public enquiry form makes a submission, the Person, and a destination record of
  another pack (`intake.role: "destination"`).
- **Journeys** (stage 53): tables and operations, no engine; nothing sends.

## Decided by the owner (2026-12-22)

1. Boards with steps for the walk-in gym and for online coaching. What moves a card is one
   trigger per step. A free trial booking moves the card.
2. Follow-ups sit on a board's steps: texts and tasks for staff. A reply stops the rest by
   default, switchable per step.
3. Follow-ups and campaigns share one weekly limit per person.
4. A quiet card stands out after a number of days set per step. Nothing moves by itself. A
   follow-up sent by itself is not contact.
5. Offers by text: the enquiry form asks a yes or no question that must be answered, with neither
   chosen. Staff can record an answer too. Without a yes only the first text that answers the
   enquiry goes; everything later needs the yes. A No thanks or STOP always beats the terms.
   Consent from accepted terms alone is a setting, off by default, pending legal advice.
6. Stage 82's Automations screen stays beside follow-ups.
7. The business-to-business parts (company, job title, data providers) are left out.
8. First name (required) and Last name (optional) wherever a person is added; every form says
   which fields are required and which are optional, in grey words after the label.

## The design

The decisions and their reasons are ADR 1370's. This section says what is built where.

### The Pipelines pack (`packs/pipelines`, general)

- `pipelines.pipeline`: name, order, who new cards go to.
- `pipelines.step`: name, pipeline, order, type (`open`, `won` shown as Done, `lost` shown as
  Dropped), what moves a card here (`movesOn`), quiet days.
- `pipelines.card`: person, pipeline, step, looked after by, note, when it reached its step, when
  staff last made contact. The `stages` behaviour keeps status and closed date. One card per
  person per pipeline (`unique`); a card that ended and comes back to a step starts a new round.
- `pipelines.source`: name, how people arrive (`staff`, `itself`), where new people start. A
  person's sources are a field the pack adds to `person`.
- Tools: the board's read, a card's read, add an enquiry, move, look after, note, log a contact,
  save a pipeline with its steps, the starters, sources, the audience of a campaign.
- `pipelines.move`: what moves a card by itself, in the business's words, and the journey signals
  of installed packs that count as it. `pipelines.template`: a pipeline to start from. Both are
  made by a product's setup and kept by the business (amended 2026-12-22).
- One automation on the `signal` trigger moves the person's open card forward to the next step
  whose move names the signal; on a pipeline's first step it starts a card.
- Screens: the board (Members → Pipelines), pipeline set-up with its Follow-ups tab and Sources
  (Member settings), Follow-ups sent and coming up, Campaigns.

### Follow-ups in the host (`packages/core/src/follow-ups`)

- `core_follow_up_plan`: what one step does, by a key the pack gives (`pipelines.step:<id>`): its
  items (a text or a task, each after a wait), whether a reply stops them, and whether its
  at-once text answers an enquiry. Saved by a person only.
- `core_follow_up`: one row per item per card: due, held for a person, sent, done, or not sent
  with the reason. Never two for one card, plan and item.
- `followUp.start` (a pack's code, when a card reaches a step) stops what was still due from the
  card's last step and lines up the new step's. `followUp.stop` when a card ends.
- The minute's step sends what is due: a task is made; a text is decided by the register (an
  answering text as `follow_up`, every other as `news_and_offers` on text), quiet hours, the
  weekly limit, and the switch "Follow-ups send by themselves". With the switch off a text waits
  for a person to press Send.
- A reply stops the person's follow-ups where the plan says so and gives whoever looks after the
  card a task to answer.

### Campaigns in the host (`packages/core/src/campaigns`)

- `core_campaign` and `core_campaign_recipient`: a name, the words, who it went to and who was
  left out with the reason. `campaign.check` answers per person before anything is sent;
  `campaign.send` is a person's, never an AI's, and cannot be taken back.
- A campaign text is `news_and_offers` on text: it needs the yes. It counts towards the weekly
  limit, and a person over it is left out and listed.

### Offers by text

- The register takes `terms` as a way a choice was made. `contact.offers` reads, for people, the
  answer in force with where it came from.
- A form question of kind `offers` must be answered; its answer is written to the register in
  the submission's batch.
- A setting, off by default: accepted terms count as a yes, with the gym's line. A no or a STOP in
  force is never overwritten by terms.

## Out of scope

- A real text provider (stages 30 and 73). Tests and local runs use the stand-in.
- Emails as follow-ups and as campaigns (the mock-ups draw both; the owner's list is texts and
  tasks). The box, the About choice and the unsubscribe line wait for stage 36.
- Connecting Facebook lead ads, Instagram messages or a phone line.
- Stage 82's rules, automations and nudges.
- The phone app's twins of the screens.

## Acceptance criteria

1. A person on a pipeline has one card; a second is refused by the host, and a second enquiry
   moves the one they have.
2. A card moved by hand, by a booking and by a check-in each end at the right step, and the
   card's history says which.
3. A card reaching a step lines up that step's follow-ups once; moving it on stops what was due.
4. An answering text goes without a yes; every other follow-up text and every campaign text is
   refused without one, with the reason listed.
5. A reply stops the rest where the step says so, and not where it does not.
6. A person gets at most the weekly limit across follow-ups and campaigns, and one a day.
7. A card with no contact for its step's days is quiet; a follow-up sent by itself does not
   clear it; a staff text, a logged call or a reply does.
8. Two organisations on one host never see each other's cards, follow-ups or campaigns.
9. A viewer, a customer and an AI caller cannot send a campaign or switch follow-ups on.
10. No test sends a real text.

## Migrations and numbers

Block **DL** in [`parallel-work.md`](../parallel-work.md): migrations 1950 to 1969, ADRs 1370 to
1379. ADR 1370 is this spec's.

## The free class page (decided 2026-12-22; built in stage 187)

Built on 2026-12-27 ([stage 187](187-free-class-and-first-weeks.md), ADR 2470). Different from what follows: it asks
for an email and a date of birth too, as one person is found by address, mobile, or name with date of birth; a full class
isn't listed; and the terms and waiver are signed after booking, on signing in.

The owner decided how it works; it is built only after he has seen the mock-ups
(`.kim/mockups/gym/members-website/free-class-phone.html`, `.kim/mockups/gym/settings/free-class.html`).

- **What a visitor does.** On the gym's website they pick a class, leave their first name and
  mobile number (last name optional), answer the offers question (Yes or No, neither chosen
  for them), agree to the gym's terms and waiver, and book. No card and no account.
- **One free class per person.** The gym does not choose the number.
- **Which classes.** The gym picks the class types that are included, in Member settings → Free
  class, and turns the page on or off there. Only those classes with a place free in the next 14
  days are listed.
- **How "one per person" is checked.** By the mobile number, put in its full form first
  (`0412 345 678` and `+61 412 345 678` are one number), against the people on file. The host
  refuses the booking when a person with that number has had a free class before, or has ever
  booked or come to a class, or holds or has held a membership or a pass: the free class is for
  a first visit. A person on file who only enquired (a card, no visit) may book: the booking is
  theirs and their card moves. Nobody with that number: a new person is made, as an enquiry
  they made themselves, and a card starts on the step the gym's set-up names.
- **What a visitor sees when they have had one.** Nothing is booked, and the message is at the
  mobile field: "We can't book a free class for this number. The free class is for a first
  visit. If you've been before, see passes and memberships." with a link to them. It does not
  say what the gym holds about the number, so a stranger typing someone's number learns only
  that it cannot book.
- **A full class.** A class with no place left is listed as Full and cannot be picked. When the
  last place goes while the visitor fills the form, nothing is booked and they are taken back
  to the list with "That class just filled. Pick another."
- **Offers by text.** The answer goes on the consent register with the question's words. A yes
  from the terms follows the business's setting, off by default (`recordFromTerms`).
- **After booking.** They see the class, the day and time and where to go, and get the booking's
  usual confirmation and reminder. The card moves by the booking's own signal; when they are
  ticked off at the class it moves again.
- **The host's part, designed on its own.** A free place is a price rule, and prices are the
  host's (ADR 0401). It gets a short design note and a security review before any build: the
  free place itself, opened to the public; the form door's checks (Turnstile, a cap per number
  and per address); and that a number is never confirmed as known.

## Suggested build order

1. **The Pipelines pack.** Objects, the open-card rule, tools, starters, tests.
2. **Follow-ups in the host.** The plans, the queue, start and stop, the minute's step, the
   weekly limit, replies.
3. **What moves a card.** The pack's automations and the free trial mark on a booking.
4. **The board.** Members → Pipelines, a card with the shared chat, New enquiry, quiet cards.
5. **Pipeline set-up.** Pipelines, steps, follow-ups on a step, sources.
6. **Offers by text.** The register's `terms`, the form question, staff's record, the setting.
7. **Campaigns.** The host's tables and operations, and the screen.
8. **Free trial booking.** The setting, the page and its form.
9. **Docs, e2e and the site.**
10. **One pack for every product.** What moves a card, a product's starting boards and its
    words leave the pack (ADR 1370 as amended 2026-12-22). Built before steps 7 to 9.
11. **The security review's fixes.** After the review of the build.

## Status

Spec agreed (owner, 2026-12-22). Each build step changes its own line here (CONTRIBUTING.md,
Working in parallel).

- **Step 1** — built — commit de06f4e32 — The Pipelines pack: `packs/pipelines` (pipeline, step, card and source; one card per person per pipeline; 11 tools; 8 automations, the booking and membership ones waiting for those packs), listed in the gym product and the hosted product. The test host keeps a staged record's status and closed date, and takes a declared call that writes no record (`packages/sdk/src/testing.ts`). No migration

- **Step 2** — built — commit 3899f835a — Follow-ups in the host: `packages/core/src/follow-ups` (plans, the queue, the send decision, the limit shared with campaigns, what a reply stops), the `followUp.*` operations, the minute's step in the runner and the reply hook; migration 1950. A follow-up's and a campaign's text go through the staff text's delivery (`deliverText`). `task.create` by the system makes a task with no author. Only the stand-in provider was used

- **Step 3** — built — commit cc8b7b6a1 — What moves a card: the pack's six automations for a class booking, a check-in, an appointment, a membership, a pass and a membership ending (step 1's files), with the rule for what counts as a trial (ADR 1370 decision 3) and `apps/runner/test/pipelines.test.ts`, which runs the pack and the host's follow-ups in the real runtime

- **Step 4** — built — commit e64b9cea0 — The board: Members → Pipelines in the gym (`packs/pipelines/blocks/pipelines-board`, the pack's `client/`), a card opened to its person with the shared conversation for a text, what is coming up with Send, Skip and Stop follow-ups, quiet cards, a new enquiry with first name required and each field marked. The shared board part is a base block (`blocks/ui-board`). Pictures drawn from dummy data (`apps/screens/previews/pipelines-board.tsx`)

- **Step 5** — built — commit 4fa4f3dbe — Pipeline set-up (`packs/pipelines/blocks/pipelines-setup`): the pipelines, a new one from a starter (its follow-ups saved with it) or blank, steps and endings with what moves a card to each, who new cards go to, the follow-ups on each step with the message writer and the text as a person gets it, whether a reply stops them, quiet days, the sources with where new people start, how messages go out (send by themselves, the weekly limit, the terms switch), and Follow-ups coming up, sent and not sent. Reached from a board (see Deviations)

- **Step 6** — built — commit 78820dc28 — Offers by text: a form's yes/no question marked `offers` (always answered, once a form, never anonymous) is kept on the consent register with its words; staff record an answer on a card or with a new enquiry; `contact.offers` reads each person's answer and where it came from. A yes from accepted terms (`recordFromTerms`, how `terms`, migration 1951) is written only while the business's setting is on with the line from its terms, never over an answer already given, and counts only while the setting stays on. The offers answer from an address the host could not confirm as that person's is not kept

- **Step 7** — built — commit ae5fdf39b — Campaigns: `core_campaign` and `core_campaign_recipient` (migration 1953), `campaign.check` (who a text would go to and why each other person is left out), `campaign.send` (a person's own act, refused in quiet hours; a first batch at once, the rest by the minute's step), `campaign.list` and `campaign.get`; Members → Campaigns in the gym (`packs/pipelines/blocks/pipelines-campaigns`): the campaigns sent, a new one in three steps and a sent one with who replied and who was left out. A campaign is a text; an email campaign is not built (see Deviations)

- **Step 8** — not built — needs: a host rule for a free place (see Deviations) — Free trial booking

- **Step 11** — built — PR #1045 — The security review's seven fixes (ADR 1370 as amended after the review): who gets the first text without a yes, the Trash, a deleted card, the limit held as the text is written, sends left half done, consent answers read by people only, a guarded card move

- **Step 9** — built — PR #1045 — Docs, e2e and the site: the pack's overview and docs pages, the glossary, the site's card and `SITE.md`, and the three screens looked at 390 wide (a step's selects take the full row there). Not done: an end-to-end test of the journey in the running app

- **Step 10** — built — commit 92cc73750 — One pack for every product (ADR 1370 as amended 2026-12-22): what moves a card is a record (`pipelines.move`) naming journey signals, followed by one automation on the new `signal` trigger; `journey.signals` lists what installed packs declare; Bookings declares `appointmentBooked`. The pack ships no board, source or starter: the gym's are setup entries in `products/gym/setup.ts` (six moves, four pipelines to start from, six sources), and its words are `products/gym/product.ts`'s. A plan is marked marketing or not by a person (migration 1952). `apps/runner/test/pipelines-second-product.test.ts` sets up a second product with its own pack's signal and no change to the pack

- **Step 12** — built — PR #1049 — The six Pipelines screens follow the one rule for a form's fields (ADR 1317): only an optional field is marked, a required one carries its missing words inside a `Form`, and no button waits for a missing field. One way to reach a new enquiry is asked at Mobile. `packs/pipelines/test/blocks.dom.test.tsx` presses the source and enquiry forms

- **Step 13** — built — PR #1107 — A card for each record, and a yes that sends what waited (ADR 1370 as amended 2026-12-24): `pipeline.oneCardFor`, a card's own record and the two uniqueness rules (`whenEmpty`, ADR 0502); the host's signals for a quote and an invoice (ADR 0802 as amended); a revised quote keeps its card; `stepRemove` with `moveCardsTo`; a text not sent for want of an answer goes when the person says yes (migration 2030). The screens for them are step 14

- **Step 14** — built — PR #1108 — The screens for a card for each record: the board's card says the record's job and amount, the card sheet shows the record with a way to open the job (`record.brief`, any record's title, standing, amount and dates in one read), and nothing is added by hand. Set-up saves a pipeline's steps and follow-ups together, a follow-up's wait can be changed, and a step with cards asks where they go before it is taken out. A product says its own word for a person, for offers and for the two answers. Drawn in the trades recordings the owner agreed on 2026-12-22

- **Step 15** — built — PR #1119 — The newest no wins (ADR 1370 as amended 2026-12-24): a no to marketing on any form counts at once for everyone on file with the email or mobile typed, signed in or not, and takes their lined-up marketing texts out of the queue; a yes from somebody on file who did not sign in stays on the submission; where the answer came from shows on the job, the card and in Follow-ups; staff may change an answer after asking, but never lift a stop. "Change answer" is a small addition the drawings did not have.

## Deviations

- **Pipeline settings are reached from a board, not from Member settings.** A slice's settings
  page holds a pack's typed settings, core's set-up pages and set-up lists, never a screen
  (`packages/core/src/places.ts`). Putting a screen there is a change to the menu contract that
  every product shares, so it is left for its own decision: the board's Pipeline settings and
  Follow-ups buttons open the pages, which carry the mock-ups' tabs (Pipelines, Sources, Messages).
- **"Who can see and work it" is not built** (the mock-up's choices per role). Whoever may call
  the pack's tools sees every pipeline; a coach's fixed role may not. Question 6 below.
- **An ending says whether it is Done or Dropped** in set-up: the mock-up drew no control for it
  and the host needs to know which (the `stages` behaviour's won and lost).
- **"New cards go to" offers staff only**, not "the coach of their trial class".

- **The free class page was not built here (step 8); stage 187 built it.** How it works was decided on 2026-12-22 (the
  section above) and it is drawn as mock-ups; the build waits for the owner to see them, and the
  host's free price rule for its own design note and security review. Until then a class booked
  by any way in (the desk booking someone, a paid single class) moves the card through the same
  signal, and an enquiry form asks the offers question.
- **A card the website's enquiry form makes gets no text without a yes** (the review's note):
  it arrives through an automation, which is not a person's word. The step's screen says a new
  enquiry's first text goes without one, which is true only of a person staff add. The owner's
  call: let the form door say an enquiry is the person's own.
- **Amended 2027-01-02: a number typed with spaces is the person's own (issue #1489).** The first
  text to a new enquiry was refused as "No mobile number" when staff typed the mobile with spaces:
  the host compares a number by its digits, and looked for those digits among the values as typed.
  A whole value that is that number now counts as theirs, however it is spaced (ADR 0590); a number
  inside a note, and an AI's run, do not. The website form above is unchanged, and is still the
  owner's call (issue #1491). A yes to offers is not enough there: nobody stands behind the number
  the form brought, so no text goes to it, by itself or from staff, until staff enter the number
  themselves or the person checks it by code.
- **Someone already on file, added to a board by hand, gets no text without a yes** (after the
  review, the safe default). Only a new person a staff member adds as an enquiry does. The
  owner may decide otherwise for the hand-added case.
- **A campaign is a text only.** The mock-up's choice of Text or Email is left out: an email
  campaign needs its own yes, sender and unsubscribe, which are not built. The mock-up's "Send a
  test to me" and the price of a campaign are left out too. A person is looked at, and left out,
  from the Check step's rows.
- **Amended 2026-12-22, one pack for every product.** A card's history now says what happened in
  the declaring pack's words ("Class booked", not "Booked a class"). Set-up has a tab the
  mock-ups did not draw, "What moves a card", and a step's follow-ups have a switch for whether
  its texts are offers. A source or a pipeline to start from is removed or edited in the
  settings lists, not on a drawn screen.

## Questions for the owner

Each is built as the plan recommends; say which to change.

1. **The Automations screen stays beside follow-ups** (plan, "Still open"). Kept.
2. **The question is about texts only.** An offer by email still needs its own yes.
3. **Recording a yes later sends the last follow-up that waited for it** (answered 2026-12-22 by
   the trades recordings; built in step 13). One a person skipped does not come back.
4. **A follow-up sent by itself is not contact**, so a new enquiry nobody has spoken to goes
   quiet while its follow-ups run.
5. **Quiet is counted in whole days**, not working days, and raises no task or notice.
6. **Every pipeline is open to all staff who may use Pipelines.** Access per role and per
   pipeline (front desk sees every card, a coach their own) is not built.
