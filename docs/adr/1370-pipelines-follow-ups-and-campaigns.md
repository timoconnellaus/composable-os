# ADR 1370: Pipelines, follow-ups on a step, and campaigns

Status: accepted, 2026-12-22.

Amends [ADR 1020](1020-rules-automations-a-business-edits-and-pipelines.md) (a booking or a
check-in moves a card; a pipeline's steps carry follow-ups),
[ADR 0675](0675-consent-to-be-contacted.md) (a follow-up text after the first needs a yes; `terms`
as a way a choice was made) and [ADR 1320](1320-a-persons-texts-as-one-history.md) (the gatekeeper's
`person-text` purpose also carries a follow-up's and a campaign's text). Records the design the
owner approved on 2026-12-22 (`.kim/plans/2026-12-22-gym-crm-mockups.md`, mock-ups in
`.kim/mockups/gym/crm/`) and the choices he had not answered, each built as the plan recommends
and listed in [stage 103](../stages/103-pipelines-follow-ups-and-campaigns.md).

## Context

Stage 82 (ADR 1020) agreed pipelines as boards worked by hand, with automations as journeys. Its
Pipelines pack, rules, engine and screens are not built. On 2026-12-22 the owner agreed a wider
board for a gym: a card that moves when the person books or turns up, messages and tasks that
hang off a step, a mark on a card nobody has spoken to, campaigns, and a yes to offers by text.

## Decision

1. **Pipelines is a general pack.** A pipeline, its steps and a card per person, with the
   `stages` behaviour (ADR 0100). The card is written by hand, not adopted from the staged
   archetype: that archetype requires a lost reason to enter a lost stage, and a gym moving a
   card to "Not now" gives none. The step's type keeps the behaviour's three values; the pack
   shows `won` as Done and `lost` as Dropped (stage 82's words).

2. **One card per person per pipeline is the database's rule.** The card declares
   `unique: [{ fields: ["person", "pipeline"] }]` ([ADR 0502](0502-declared-uniqueness.md),
   unchanged). A person who comes back after their card ended gets the same card back on a step,
   with its history, and the card's `round` goes up by one: a round is what the card's
   follow-ups are grouped by, so the step's follow-ups go again. Considered and dropped: a rule
   over open cards only, which needed `unique` to count by a staged object's status (a platform
   change for one pack) and left a person with several ended cards on one board.

3. **A card moves by a trigger, one per step (amends ADR 1020, which had nothing move a card).**
   A step's `movesOn` is one of a fixed list: by hand, a free trial class booked, a free trial
   class attended, any class booked, an appointment booked, a membership or pass started, a
   membership ended. The pack's automations listen to those records (each `onlyWith` its pack)
   and move the person's open card to the step naming the trigger. Three rules bound it:
   - a card only moves forward (to a step later in the pipeline's order, or to an ending);
   - a trigger on a pipeline's first step starts a card for a person with no open card there (a
     membership ending starts Win back); on any other step it moves a card and never starts one;
   - a card that ended is not moved, except back to that first step when its trigger happens
     again (a member whose membership ends a second time is on the win-back board again).
   A person arriving from a source starts where the source says, not by a trigger.
   **What counts as a trial.** Bookings has no kind of booking called a trial, and none is added:
   a step that waits for a trial class booked moves on the first class booking of a person whose
   card is before it, and one that waits for a trial class attended moves when they are ticked
   off at a class. An enquirer who books a class has booked their trial.

4. **A reply is not a trigger yet.** The mock-ups list "when they reply to a message". A reply is
   the host's (ADR 1320) and reaches no pack code. It stops follow-ups (decision 8) and is shown
   on the card; moving a card on a reply needs an automation trigger for a text received, which is
   not built.

5. **Follow-ups are the host's, kept apart from the pack.** A step's follow-ups are a plan
   (`core_follow_up_plan`) under a key the pack gives, and each card's are rows with a due time
   (`core_follow_up`) the minute's step reads. A pack's code says only "this card reached this
   step" (`followUp.start`) and "this card ended" (`followUp.stop`): it never holds the words,
   an address or a number, and it cannot send.
   - **Why not a journey per step.** The plan proposed storing a step's follow-ups as a journey
     (stage 53's tables) so there is one engine. The journey engine is not built (stage 82 step
     5), a journey's send step is email only, and a journey version is published by a person each
     time. A queue of rows with a due time is the same shape the engine will read (`next_at`); its
     send decision (`followUpDecision`) is written to be the one the engine's send step calls.
   - **Why the host holds the words.** Words that go out with nobody pressing Send must be a
     person's. `followUp.plan.save` is a person's operation (`actors: ["human"]`), so no
     extension, automation, assistant or MCP client can change what a follow-up says.

6. **What a follow-up is.** A text or a task, due at once or after 1 or 2 hours, 1, 2, 3 or 5
   days or 1 week from when the card reached the step. At most 8 on a step. A task is for whoever
   looks after the card, or a named staff member. A follow-up goes once per card and step: a card
   moved back does not get that step's messages again. Emails are not built (stage 36).

7. **The send decision.** For a text, in this order: the words (details filled, two texts at
   most, the business's name first and "Reply STOP to stop" last); the register and the number
   (`contactDecision`); quiet hours (it waits for their end); the weekly limit (it waits for the
   next free day); the switch "Follow-ups send by themselves". A refusal by the register is final
   and listed under Not sent with its reason. A task is not held by any of them.

8. **What stops them.** Always: the card moves to another step or ends, and a STOP. By default,
   and switchable per step: a reply. A reply also gives whoever looks after the card a task to
   answer. Staff may skip one or stop a card's.

9. **Off until a person switches it on.** `followUp.settings.update` with `sendOnOwn` is a human
   admin's, shown every message's words first. Until then a text that is due is held, and a staff
   member sends it with `followUp.send`.

10. **A follow-up text after the first needs a yes (amends ADR 0675).** A follow-up was
    `follow_up`, which needs no yes. Now only one text per card may go as `follow_up`: the at-once
    text of the first step a card is put on, when nothing has been lined up for that card
    before. Every other follow-up text, and every campaign text, is `news_and_offers` on the
    `text` channel. Nothing reads the words for an offer; the screen tells the gym to leave
    offers out of the answering text.

11. **A yes is asked, never assumed.** A form question of kind `offers` has two answers and
    neither is chosen; the form is refused without one. The answer is written to the register
    with `how: form` and the question's words, a no as well as a yes, so "not asked" is no row.
    Staff record one with `person.contact.record`. **Accepted terms count only when the business
    switches that on** (`how: terms`, off by default, a human admin's, with a warning that it
    needs legal advice), and never over a no or a STOP in force.

12. **One weekly limit for follow-ups and campaigns.** At most 3 texts in 7 days and 1 in a day
    to one person across both, counted from `core_text_message` by source. A business may lower
    the week to 1 or 2, never raise it. A follow-up over the limit waits; a campaign leaves the
    person out and lists them. A staff member's own text and a class reminder are not counted.

13. **A campaign is the host's; who it goes to is the caller's.** `core_campaign` holds a name,
    the words and the people. A pack's tool works out the people from its own records (a
    pipeline, a step, a source); the host decides, per person, whether the text may go.
    `campaign.send` is a person's own act (`outbound`, `actors: ["human"]`) and cannot be taken
    back.

14. **A quiet card is worked out when the board is read.** A card is quiet when its step has a
    number of days and the latest of these is that many whole days ago: it reached the step, a
    staff member logged a contact, a staff member texted the person, the person replied. A
    follow-up sent by itself is not contact. Nothing is stored, sent or moved.

15. **Sources are the pack's.** A list the business keeps, each saying where a new person starts.
    A person's sources are a field on the person; merging two people keeps both.

16. **Who works a pipeline.** Admins and members work every pipeline. The mock-ups draw a choice
    per pipeline for the front desk and coaches (work every card, their own, see, not see). A
    limit per pipeline per role is a host rule that does not exist (a pack role's `mine` is fixed
    in code); it is not faked in the pack's tools and is not built.

## Consequences

- A gym's board exists before stage 82's rules and engine. When that engine is built, a journey's
  send step and a follow-up share one decision, and "add to a pipeline" is the pack's tool.
- The host keeps a second kind of automatic message beside routine messages. Both ask the
  register; only follow-ups and campaigns count towards the weekly limit.
- A business that texts offers must collect the yes first. An enquiry form without the question
  gives people who get one answering text and nothing after.
- Whether accepted terms are consent to marketing texts is not settled here; the setting ships
  off and says so.

## Amended 2026-12-22: one Pipelines pack, set up by each product

The owner decided the same day that every product uses this one pack, each set up its own way,
and that what a product ships is a starting point a business changes, never a lock. Decisions 3
and 15 are amended; the consent rules of decisions 9 to 12 are unchanged.

- **What moves a card is a record, not a fixed list (amends decision 3).** A step's `movesOn` is
  a relation to `pipelines.move`: a name in the business's words and the journey signals
  ([ADR 0802](0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md)) that count as it. The pack names no other pack. A pack
  that wants its events to move cards declares a journey signal (Bookings gains
  `appointmentBooked`); a business adds, changes and removes moves in Pipeline settings. The
  three rules that bound a move (forward only, a first step starts a card, an ended card comes
  back only to a first step) stay in the pack's code and name no board, step or signal.
- **A signal starts an automation.** An automation's trigger may be `{ type: "signal" }`
  (optionally only some signals): it runs once per signal the host recorded in a write, with the
  Person as its record and the signal's id and record on the event. It needs `person` among what
  it reads. The pack's six automations for Bookings and Memberships are one, `signalled`.
  `journey.signals` (read) lists what the installed packs declare, for the screen that picks them.
- **A product's starting boards are its setup (amends decision 15).** The pack ships no pipeline,
  source, move or starter. A product's setup entries make them as ordinary records
  (`pipelines.move`, `pipelines.template`, `pipelines.source`, and a pipeline with its steps where
  a product wants a board from the first day). Setup makes each once; a business that changes or
  removes one keeps its change. A template carries a pipeline's outline and its follow-ups; the
  follow-ups are saved when a person makes a pipeline from it, since only a person saves a plan
  (decision 6).
- **A product's words.** The pack's screens say "Pipelines", "New enquiry", the offers question
  and the line about terms in neutral words (`packs/pipelines/words.ts`); a product replaces any
  of them in its `words` under `pipelines.<key>`. `screens.mine` returns the product's words and
  the staff app gives a pack's screen the ones under its own id.
- **A step's texts are marketing unless a person says they are not.** `core_follow_up_plan`
  gains `marketing` (migration 1952), true unless a person saving the plan sets it false. The
  first text answering an enquiry needs no yes, as before. On a plan marked not marketing the
  later texts need no yes either ("Did you get our quote?"); a STOP, a blocked number and the
  weekly limit still hold. Only a person saves a plan, so only a person sets the mark; setup, an
  assistant and pack code cannot. The screen asks before it is switched off.

## Amended 2026-12-22: after the security review

A review of the build found seven faults. What changed, each with a test that failed first:

- **Who gets the first text without a yes.** Only an enquiry the person made: a new person a
  staff member adds as an enquiry, in the card's first round. The pack says so
  (`followUp.start`'s `enquiry`) and the host keeps it only for a tool a person called
  themselves, never an AI's run, an MCP client's or an automation's. A card added by hand for
  someone already on file, a card another pack's signal made and a card that came back all need
  a yes. A person who said no, and a child, never get it, whoever made the card.
- **The Trash.** `followUpDecision` refuses a person in the Trash, so neither a follow-up nor a
  campaign reaches them; the campaign operations name only people the caller may see.
- **A deleted card.** The pack's `cardRemoved` automation stops everything lined up for the
  card, every round (`followUp.stop` with `record`).
- **The limit is held as the text is written.** `reserveOutreach` writes the text row only if
  the person still has room, in one statement under the client's lock, so two sends reaching
  one person in the same moment send one text. The row waits as `scheduled` and counts.
- **A host that stops mid-send.** `settleStuckOutreach` (the minute's step, every fifth minute, one read when there is nothing) settles a follow-up,
  a campaign's person and their text left `sending` for ten minutes as failed and not confirmed;
  nothing is sent again, and a failed text no longer counts against the limit. While a
  campaign's person is `sending`, `settled_at` is when they were claimed.
- **What a person answered is read by people only.** `campaign.check`, `campaign.get`,
  `followUp.list` and `followUp.preview` are `actors: ["human"]` and off MCP, as `contact.offers`
  is (ADR 0678); names come through the visibility seam.
- **A card moves only from where it was read** (`record.update`'s `from`); a move that lost the
  race reads again, so a signal never takes a card back over a move it did not see.

## Amended 2026-12-24: a card for each record, and a yes that sends what waited

The owner approved the trades boards on 2026-12-22 as eight recordings. A trade's Quotes board has
one card per quote, not one per customer, and a reminder held for want of a yes goes once the
customer gives it. Both are general, so any product may use them. Decision 2 is amended.

- **A pipeline has a card for each person or for each record (amends decision 2).** A pipeline's
  `oneCardFor` is `person` (as before, and what an existing pipeline is) or `record`. It is chosen
  when the pipeline is made and does not change after. On a `record` pipeline a signal moves the
  card of the record that made it (this quote) and no other of the same person's, so a customer
  with two quotes has two cards. Two database rules hold it: one card per person and pipeline
  while the card has no `recordKey`, and one per record and pipeline
  ([ADR 0502](0502-declared-uniqueness.md), as amended the same day). Nobody adds a card by hand
  on such a pipeline: a card with no record would have nothing behind it.
- **A revised record keeps its card.** A signal may say which record it takes the place of (a
  revised quote's old one). The old record's card becomes the new one's and starts over on the
  step that waits for the signal, so a customer never has two cards for one piece of work. What
  the earlier round had lined up stops there: starting a card's follow-ups stops every other
  round's.
- **A yes sends what waited for it.** A follow-up text refused only because nobody had asked the
  person (`no_consent`) is marked `on_yes` (migration 2030). When the person says yes to offers by
  text, on a form or to staff, the latest one of each card is due again and is checked afresh; the
  older ones stay not sent. Moving the card on, ending it, a reply (where the step stops on one),
  a no and a STOP clear the mark, so an old message never goes out of place. A person who said no is
  not asked again by this: only "nobody asked" waits. It holds for every product, the gym's boards
  included, and replaces stage 103's third question's answer.
- **A step taken out may send its cards elsewhere.** `stepRemove` takes `moveCardsTo`, a step of
  the same pipeline; the cards on it go there as one write each, their follow-ups with them. An
  ending's cards go only to another ending.

### The words a card and its text take from a record

A trade's Past customers board has one card for each customer, and what comes due differs from
one to the next: a hot water service for one, a gutter clean for another.

- **A signal may say what happened in the record's own words.** `says` names a text field of the
  signal's object ("Hot water service due"). A card's history shows it in place of the signal's
  label; an empty field leaves the label.
- **A step's text may hold a detail of the record that brought the card there**, by the blanks its
  pack declares ([ADR 1471](1471-message-blanks-in-a-staff-members-text.md), as amended the same day). The
  pipelines pack hands the record to `followUp.start` as `subject` and reads nothing from it. The
  step's screen offers only the details of the signals its own move counts.
- **Two steps may wait for the same thing.** A signal moves an open card to the next step that
  names it. A person with no card, or with one that ended, starts only where the
  first step names the signal; if a later step's move is narrower (it counts only some of
  what the first step's counts), the card starts on that one. Two moves that count the same things
  start on the first step. So a customer
  whose service comes due is on Service due whether or not they had a card on Job done.
- **A signal may start a card's step over.** A customer who does not answer the reminder for one
  service stays on Service due, and the next service would find their card already there and say
  nothing. A signal that declares `startsOver` says each record is a matter of its own: a person's
  card already waiting on the step for it starts that step again, about the new record, and what
  the earlier one had lined up stops. The same record told twice changes nothing. A signal that
  does not declare it leaves such a card alone, as before.
- **A signal may be only about its own record.** One that declares `sameRecord` (a service booked)
  leaves a card that another record of the same object brought there, so booking the hot water
  service does not end the gutter clean's reminder. A card about something else, or about
  nothing, moves as before.

## Amended 2026-12-24: the newest no wins, whoever typed it

A customer on file who answered a public form without signing in had their answer about marketing
kept on the submission only, so a no there did nothing and an earlier yes went on being used. The
owner's decision: marketing after someone says no isn't acceptable. For every product's forms
(`packages/core/src/intake/offers.ts`):

- **A no counts for everyone on file the form names**: by the email typed (as one mailbox, everyone
  who shares it) or the mobile typed. Signed in or not, on a personal link, and also when the
  answers are kept as spam. Somebody can end another person's marketing texts this way. That
  costs a question to put right; the other mistake texts someone who said no. A no or a stop already
  in force stays as it is. A record in the Trash is not on file: one restored later has the answer it
  went there with.
- **A yes from an unconfirmed address never counts for somebody on file**: it turns nothing on,
  renews nothing, and stays on the submission for staff to ask about. Nor does it count for a new
  person whose mobile somebody on file already has.
- **"Keep me updated" answered no** (a `marketing` consent line, which names no channel) is a no to
  news and offers by text, email and push, by the same rule; a yes to the offers question on the
  same form keeps texts. Left unanswered, it says nothing.
- **It takes effect at once.** The no is written in the submission's own batch, and with it every
  marketing text lined up for the person moves to Not sent, "said no"; texts a plan marks as about
  their own quote or job, and staff's tasks, stay. Campaigns ask the register at sending, as before.
- **Where the answer came from is kept** with it (the choice's `reason`): the form's name, and "not
  signed in" where nothing confirmed who typed it. `contact.offers` and `followUp.list` give it
  as `from`; the job, the card and the Follow-ups list show it.
- Staff may change an answer after asking (the "Change answer" button), but never lift a stop, which
  is the person's own. Nor does a yes staff type into a form for them: it stays on the submission.

## Amended 2026-12-25: a card takes the staged archetype

Decision 1 said the card is written by hand, because the staged archetype requires a lost reason. The
archetype may now leave that out ([ADR 1920](1920-one-kind-of-board.md)), so the card takes it. A card
still moves to "Not now" with no reason given, and nothing stored changes.

## Amended 2026-12-26 (stage 188)

A campaign stays the way to send news and offers. Telling people about a change is not a campaign and
needs no yes (ADR [2480](2480-telling-people-about-a-change-is-a-purpose-of-its-own.md)).

## Amended 2026-12-27: enquiries by themselves, and waits up to 90 days

[ADR 2472](2472-an-enquiry-and-a-first-chat-are-signals.md): an enquiry form and a first chat put a card on the
board. [ADR 2475](2475-messages-for-the-first-weeks.md): a follow-up may wait up to 90 days (point 6 said a week).
[ADR 2470](2470-a-free-first-one-booked-by-the-host.md) builds the free class page.

## Amended 2027-01-02: the board's card names two packs it can do without

The board's screen names Bookings and Forms in `usesIfInstalled`
([ADR 1385](1385-a-screen-reads-other-packs.md)), to show a person's next class and what they asked. It is the
one place the pack names another. What moves a card still names none, and a product without those
packs has the same board.
