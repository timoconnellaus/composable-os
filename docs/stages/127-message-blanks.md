# Stage 127: Message blanks a pack declares

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Routine message,
Routine mail kind, Saved reply, Journey, Party, Value mark, Conversation), ADRs
[0590](../adr/0590-routine-mail.md) (routine mail: declared words, slots the host fills),
[0749](../adr/0749-saved-replies-inbox-categories-and-the-inbox-screens.md) (saved replies: fixed
slots), [0800](../adr/0800-journeys-as-a-host-primitive.md) (journeys),
[0802](../adr/0802-journey-signals-declared-by-shipped-packs-recorded-in-the-write.md) (a shipped
pack declares, the host records), [1141](../adr/1141-parties-a-core-record-on-any-object.md)
(parties), [1002](../adr/1002-products-built-once-added-to-or-bespoke.md) (words are the
product's), [0404](../adr/0404-behaviours-are-the-vocabulary.md) and
[0405](../adr/0405-skills-ship-with-the-platform.md) (rules live in the host; no workaround in a
pack); stage [36](36-inbox.md) ("Free merge fields", weighed and rejected) and stage
[53](53-journeys.md) (the slots of a journey message); the trades brief
[`docs/domains/trades.md`](../domains/trades.md); code: `packages/sdk/src/routine-mail.ts`,
`packages/core/src/inbox/saved-replies.ts`, `packages/core/src/journeys/definition.ts`,
`packages/ui/src/components/messages.tsx` (`MessageDraft`). The mockups are in
`.kim/mockups/message-blanks/`.

Status: **draft, not agreed (2026-12-22)**. A design written in a cloud session for the owner to
read. No interview has been held and nothing here is decided. It asks the owner eight questions
(at the end). Their recommended answers are the **working defaults** the rest of this draft is
written to (recorded 2026-12-22 so that review can go on); they are not the owner's decisions, and
he can change any of them. Nothing is built, and nothing may be built from it
until the status says "spec agreed". ADR 1470 is kept for the decision and is written when the
owner agrees; `CONTEXT.md` and `docs/architecture.md` change then too.

## Picking this up

1. The owner reads the eight questions at the end and the mockups, in an interview
   (`skills/design-screens`). Pushback on a screen is redrawn with
   `node .kim/mockups/message-blanks/draw.cjs`.
2. Once agreed: the status line here becomes "spec agreed", ADR 1470 is written, and `CONTEXT.md`
   gets **Message blank** and **Prepared message** (and Saved reply's and Journey's entries name
   them). `docs/architecture.md` gets the two declarations.
3. The frames are drawn in FigCraft and agreed, then step 1 is built.

## Goal

A business changes the words of the messages its staff send, and the words still fill themselves
in. Jo at a plumbing business opens a work order and the text to the tenant is already written:
"Hi Amy, it's Jo from Marsh Plumbing & Gas, sent by Cooks River Realty. We have a job at 3/41
Wardell Road: Toilet cistern runs constantly. Can we come Wed 9 Dec between 8 and 10 am, or Thu 10
Dec between 12 and 2 pm?" Amy, Jo, the business, the agency, the address, the fault and the two
times are **blanks**: places in the words that the host fills for this job. The business can
reword the message around them. A gym does the same with "your {class} on {day}".

The pack that owns the records says which blanks exist. The host fills them. Nobody, a pack, a
screen, an AI or a member of staff, can put an arbitrary field of an arbitrary record into a
message.

## What exists today (from the code, `main` at 2026-12-22)

- **Routine messages** (ADRs 0590, 0670). A shipped pack declares `routineMail`: kinds, each with
  its words and named slots. A slot is a field the host reads from the record (as text, a time, a
  date, money or a count), a choice among declared words, a moment, a count, a flag, a link to the
  business's site, the business's name, or one line per related record. The host fills them,
  checks every value (`unroutineText`) and sends without a person's approval. The words are the
  pack's: a business can turn a kind off and cannot reword it. The contract check
  (`routineMailIssues`) refuses a slot that is not declared, a path that leaves the pack, and words
  that hold a link, an address or markup.
- **Saved replies** (stage 36, ADR 0749). A person's own words for a reply in the Inbox, with
  three slots fixed in core: `{{person.firstName}}`, `{{staff.firstName}}`, `{{business.name}}`.
  The host fills them for one conversation (`savedReply.fill`). A slot with no value is left
  empty and named, so the person fixes it before sending.
- **Journey messages** (stage 53). A business's words with slots fixed in core: `{firstName}`,
  `{business}`, `{record}` (the title of the record the signal came from), `{member}` for a
  guardian, `{site:/path}` and `{unsubscribe}`. The spec promised "a plan's or class type's name"
  as a slot and left it for later, because core cannot name a pack's field.
- **The inbox's auto-acknowledgement** (stage 36) takes fixed slots only.
- **A conversation knows its record.** `core_conversation` has `about_object` and `about_id`
  (`conversation.setAbout`).
- **The Tradies designs draw a filled message a person sends**: the text asking a tenant for a
  time (`.kim/mockups/trade/arrange-access/`), the email to a property manager when a tenant does
  not answer, the job report email. The shared part is `MessageDraft`. The words in those frames
  are fixture text. Nothing says where they come from, and a business cannot change them.
- **Parties** (ADR 1141). A job's tenant, agency, property manager and landlord are `core_party`
  rows in roles the job declares. `record.contacts` already reads the name and phone of a job's
  customer and tenant for the crew.
- **Free merge fields were weighed and rejected** (stage 36): any field of any record in a message
  is a way to send a reader what they should not see.

So there are four lists of slots, each written by hand in the place that uses it. Three are fixed
in core and know nothing of a pack's records. The fourth belongs to one routine kind and cannot be
used anywhere else. A message a person sends about a job has no declared words at all.

## The design in one page

1. **A blank is declared by the pack that owns the record.** `messageBlanks` in the manifest names,
   for one of the pack's objects, the blanks a message about a record of that object may use.
   Each blank has a label for the people who write messages, and says where its value comes from.
2. **A pack declares the messages its screens offer a person to send** (`preparedMessages`): what
   the message is about, who it goes to, its channels and its starting words. This is the
   Tradies text asking for a time.
3. **The business changes the words.** A human admin rewrites a prepared message with the blanks
   its pack declared, and sees it filled for a real record before saving. A product ships its own
   starting words in `product.ts`.
4. **The host fills every blank.** It reads the value itself, as the person who is filling the
   message, formats it with the display helpers and checks it. The screen gets finished words.
5. **Saved replies and journey messages use the same blanks** when they are about a record, and
   the three fixed lists in core become one list of the host's own blanks.
6. **Routine messages do not change.** Their words stay the pack's and their slots stay as they
   are. Whether a business may reword them is question 6.

## A blank

A blank is a named place in a message's words. Its full name is `<pack>.<object>.<name>`
(`jobs.job.fault`), or `core.<name>` for one of the host's own. People never type the name. They
pick a blank from a list by its label and see it in the words as a chip.

### The host's own blanks

Declared once in core, offered in every message, and replacing the three hand-written lists:

| Blank | Label | Filled from |
| --- | --- | --- |
| `core.to.firstName` | Their first name | The person the message goes to |
| `core.from.firstName` | Your first name | The staff member sending it; empty in a message nobody sends by hand |
| `core.business.name` | Business name | Settings → General |
| `core.member.name` | Member's name | A guardian's version only: the person the record belongs to |

The words already saved keep working: `{{person.firstName}}`, `{{staff.firstName}}` and
`{{business.name}}` in a saved reply, and `{firstName}` and `{business}` in a journey, are read as
other spellings of these blanks. No saved words are rewritten.

### A pack's blanks

```ts
// packs/jobs/index.ts (a sketch; the names are the build's to settle)
messageBlanks: {
  job: {
    blanks: {
      fault:   { label: "What needs fixing", field: "title", max: 80 },
      address: { label: "Address of the job", field: "site.line1" },
      suburb:  { label: "Suburb", field: "site.suburb" },
      sentBy:  { label: "Who sent the job", party: "agency" },
      total:   { label: "Quoted price", field: "quoteTotal", format: "money",
                 currency: "currency", shownTo: ["customer"] },
    },
  },
  visit: {
    blanks: {
      day:    { label: "Day of the visit", field: "startsAt", format: "date", zone: "timeZone" },
      window: { label: "Arrival window", field: "arrivalWindow" },
      crew:   { label: "Who is coming", staff: "lead" },
    },
  },
}
```

A blank's value comes from one of these, and from nothing else:

- **A field of the record** (`field`), read by the host. This is routine mail's field slot
  (`RoutineFieldSlot`), with the same formats (text, datetime, time, date, money, count), the same
  zone and currency paths, and the same limits: a path stays inside the pack's own objects, and a
  field that holds an email address, a link, a phone number or a user is refused. A field marked
  restricted (stage 54) is refused too.
- **A party's name** (`party`): the name of whoever is on the record in that role, a role the
  object declares (ADR 1141). New with this stage. Only the name: never their address or phone.
- **A staff member's first name** (`staff`): a field of the record that points at a staff member
  (the plumber who is coming). New with this stage. Only the first name.
- **Something the screen passes** when it asks for the message, of a declared type: a moment
  (`at`), a window (`window`: a start and an end, written with `formatClockRange`), a choice among
  declared words, a whole number up to a bound, or a flag. These are routine mail's `at`, `choice`,
  `count` and `flag`, plus the window. A screen never passes free text.

`shownTo` narrows who may be sent a blank, among the people the message can go to: a quoted price
goes to the customer, never the tenant. Left out, every recipient of the message may be sent it.
`private: true` means what it means in routine mail: never in a push.

### What the check refuses

`cos ext check` and the install check refuse, with the path and the reason:

- a blank on an object that is not the pack's own, or whose path leaves the pack;
- a field of a kind listed above as refused, or a field that does not exist;
- a `party` role the object does not declare, or a `staff` field that points at no staff member;
- a label that is missing, or two blanks of one object with the same label;
- on an object that opens to customers (`customer.read`), a field blank the customer could not
  read for themselves, unless the blank says `staffSends: true`, which keeps it out of any message
  the host sends by itself;
- more than 24 blanks on one object;
- `messageBlanks` or `preparedMessages` in a runtime extension (`outside_audience`), as with
  `routineMail` and `journeySignals`: these decide what customers are sent, so they are reviewed
  code.

## A prepared message

A prepared message is one a pack's screen offers a person to send about a record, with words
ready. The person reads it, may change it, and presses send. It is never sent by the host alone;
that is a routine message.

```ts
preparedMessages: {
  askForATime: {
    label: "Asking for a time",
    description: "Sent by the office to whoever lets the crew in, offering one or two times.",
    about: "job",
    to: { parties: ["tenant"], fields: ["customer"] },   // the first that the job has
    channels: ["text", "email"],
    slots: { first: { window: true }, second: { window: true, optional: true } },
    words: {
      text: "Hi {core.to.firstName}, it's {core.from.firstName} from {core.business.name}" +
        "[, sent by {sentBy}]. We have a job at {address}: {fault}. " +
        "Can we come {first}[, or {second}]?",
      email: { subject: "A time for {fault}", text: "…" },
    },
  },
}
```

- **`about`** is one of the pack's objects. The message may use that object's blanks by their
  short name, the host's blanks, and its own `slots` (what the screen passes).
- **`to`** uses the shape `record.contacts` already has: fields of the record that point at a
  Person, and party roles. The host chooses the recipient from the record in that order. A screen
  names a record, never an address.
- **Words** use routine mail's template form (`parseTemplate`): `{blank}` and optional parts
  `[...]`, which are left out when a blank inside them is empty. They pass `unroutineWords`: no
  link, no address, no markup.
- **The check** refuses a blank that is not declared, a blank that may be empty outside an optional
  part, a blank whose `shownTo` excludes someone in `to`, a `private` blank in a push, and a text
  that cannot fit two segments with every blank at its longest. These are `routineMailIssues`'
  rules, used again.

### Whose words win

1. the business's own words, where a human admin has written them;
2. otherwise the product's (`product.ts`, `messages: { "jobs.askForATime": { text: … } }`),
   checked by the products check with the same rules;
3. otherwise the pack's.

The business's words are data: one row per message and channel, with a version, who wrote it and
when, and the earlier versions kept. Removing them goes back to the product's or the pack's words.

### Changing the words

Only a human admin changes them (`actors: ["human"]`, `settings:manage`, not on MCP), as with
`routineMail.settings.update`: the words go to customers under the business's name. An AI may
suggest words in the chat; a person saves them.

A save is refused, with what to fix, when the words use a blank the message does not have, leave a
blank that can be empty outside an optional part, break `unroutineWords`, or are too long for the
channel. The answer says how the words read for a real record, so the screen shows the preview
before the save (E6, S3).

## Filling

`preparedMessage.fill({ message, record, channel?, values? })` answers the finished words, who
they go to (a name and a masked address or number), and the blanks left empty.

- **The host reads as the caller.** Every field goes through the visibility seam with the caller's
  account, so a staff member who cannot read a job's price gets that blank empty and named. The
  declaration adds no reach.
- **The record must belong to the recipient.** The recipient is chosen from the record (`to`), and
  each blank's `shownTo` is checked against how they are on it. A message cannot be filled about
  one person's record and sent to another.
- **Every value is checked** with `unroutineText`: one line, within its length, nothing that is or
  becomes a link, no address, no markup. A value that fails is left empty and named, with the
  reason.
- **An empty blank** inside an optional part drops the part. Anywhere else it is left empty and
  named (`missing`), and the screen shows it before the person can send.
- **What the screen passes** is checked against the declared type: a moment, a window, a key of the
  declared choices, a number in range, a flag. Anything else is refused.
- **It writes nothing and sends nothing.** Sending stays where it is: the inbox's send for a
  conversation, and stage 30's path for a text a person sends, which is not built and is outside
  this stage.
- **An AI caller may fill** (it reads only what it may already read) and may not send by this.
  A filled message an AI drafted is still read and sent by a person.

## Saved replies and journeys

**Saved replies.** The picker in the saved reply editor offers the host's blanks and, under each
installed pack's object, that object's blanks that are safe in a reply: field and party blanks,
none that a screen passes. `savedReply.fill` fills record blanks from the conversation's `about`
record when it is of that object. When it is not, the answer lists the person's records of that
object the caller may read, and the composer asks which one ("Which visit?"). With none, the blank
is missing, as today. The record's person must be the conversation's person.

**Journey messages.** A journey that starts from a pack's signal may use the blanks of the signal's
object in its messages, filled from the record the signal came from. This is the "plan's or class
type's name" stage 53 left open. Only blanks the person could read for themselves are offered
(never one marked `staffSends`), since nobody reads a journey message before it goes. `{record}`
keeps working.

**Not changed:** the inbox's auto-acknowledgement and stage 36b's campaigns are about no record,
so they get the host's blanks only.

## The operations

All in the registry, with zod schemas and a model-facing description. Audience `staff`.

| Operation | Who | What |
| --- | --- | --- |
| `messageBlank.list` | staff, read | The blanks a message, a saved reply or a journey may use, with labels in the product's words and a sample value |
| `preparedMessage.list`, `.get` | staff, read | Each installed pack's prepared messages, the words in force and whose they are |
| `preparedMessage.fill` | staff who may read the record | The finished words for one record (above). Read-only |
| `preparedMessage.preview` | `settings:read` | Words not yet saved, filled for a record, with what a save would refuse |
| `preparedMessage.setWords`, `.resetWords` | human admin, `settings:manage`, not on MCP | The business's own words for one message and channel |

`savedReply.fill` gains the record it should use and the choice of records in its answer.
`journey` checks accept a pack's blanks. No operation takes a blank's value as free text.

## The screens

Screens follow [`docs/ui-rules.md`](../ui-rules.md) and
[`docs/screen-standards.md`](../screen-standards.md). The mockups are drawn in the Tradies theme
at 1280 and 390 (each has a `-phone` file), light, on the shell and stylesheets of the Jobs
settings mockup (`.kim/mockups/trade/jobs-settings/`), by `draw.cjs` beside them. They are mockups
for the owner's interview: the FigCraft frames are drawn and agreed after it
([`design/README.md`](../../design/README.md)), and nothing is built before that.

| Mockup | Screen kind | What it shows |
| --- | --- | --- |
| `messages-in-jobs-settings` | Set-up page (S1 to S4) | The messages group at the end of Jobs settings: each message with its first words and whether they were changed |
| `changing-the-words` | Editor (E2, E5, E6) | One message open: the words with blanks as chips, the list of blanks, how it reads for a real job |
| `adding-a-blank` | Editor | The list of blanks open, grouped under The person, You and the business, The job |
| `a-blank-with-nothing-in-it` | Editor (E2) | A save refused: a blank that can be empty needs "leave this part out when it is empty" |

Rules applied: U6 (no "field", "slot", "variable" or "template" on a screen: a blank is "a blank",
its label is the thing it holds), U13 (a blank has one label everywhere it is offered), U38 (a
label read alone names the thing: "Day of the visit"), U39 (the trade's words: "work order",
"tenant", "arrival window"), U41 (the words pass `avoid-ai-writing`), U11 and S3 (the preview says
what customers will read before the save). The words on the mockups and this spec were run through
the skill's detector on 2026-12-22 and came back clean; the owner has not read them yet.

## Privacy and safety

- The list of blanks is the whole of what a message can say about a record. It is written in
  reviewed code by the pack that owns the record.
- A blank adds no reach for staff: the host reads as the caller.
- A blank reaches only the person the record says it may: `to` and `shownTo`.
- A message the host sends by itself (a journey) uses only blanks the person could read for
  themselves.
- Nothing typed by a member, a screen or an AI becomes a blank's value as free text, and every
  value is checked for links, addresses and markup before it is in the words.
- A push never carries a private blank.
- Who changed a message's words, and each earlier version, is kept. The words of a filled message
  are stored only when it is sent, by whatever sends it, as today.
- Erase and merge need nothing new: blanks store no values.

## Out of scope

- Sending a text a person wrote (stage 30's person-sent text). Texts are not touched here.
- Rewording routine messages (question 6).
- A business's own fields as blanks (question 7).
- Links in a prepared message (routine mail's `link` and `formLink` slots).
- Rich text, pictures and attachments. The job report's attachment is its own declaration
  (ADR 0737's writer).
- Campaigns (stage 36b).
- The CRM's follow-ups, form fields, class set-up, programs and gym set-up are not changed.

## Acceptance criteria

1. A shipped pack's manifest with `messageBlanks` and `preparedMessages` passes `cos ext check`;
   each refusal listed under "What the check refuses" and under "A prepared message" has a test
   that shows its path and reason.
2. A runtime extension declaring either is refused at install with `outside_audience`.
3. `preparedMessage.fill` for a job with a tenant and an agency answers the words with every blank
   filled, addressed to the tenant. With no tenant it is addressed to the customer and the part
   naming the agency is left out when the job has none.
4. A caller who cannot read a field gets that blank empty and named, never its value.
5. A blank with `shownTo: ["customer"]` is refused by the check in a message that can go to a
   tenant, and is never filled for one.
6. A value holding a link, an address or markup is left empty and named with the reason.
7. `preparedMessage.setWords` is refused for an AI caller and over MCP, and for words that use an
   unknown blank, leave an empty-able blank outside an optional part, hold a link, or overflow the
   channel. Each refusal says what to fix.
8. After `setWords`, `fill` uses the business's words. After `resetWords` it uses the product's,
   or the pack's where the product has none. Every version is kept with who wrote it.
9. A product's words for a message are checked by the products check with the same rules.
10. A saved reply holding `{{jobs.visit.day}}` fills from the conversation's visit; where the
    conversation is about nothing, `savedReply.fill` answers that person's visits to choose from;
    a visit of another person is refused.
11. Saved replies and journeys written before this stage fill exactly as they did.
12. A journey from `bookings.booked` may use the booking's class name and day, and is refused a
    blank marked `staffSends`.
13. The labels shown come from the product's words where it has them (the gym's "class", a
    studio's "session").
14. The four screens match their agreed frames at 1280 and 390, light and dark.
15. The generated docs list each pack's blanks and prepared messages (`apps/docs`).

## Dependencies

- "A product's own words" (ADR 0980 decision 5 as ADR 1002 changed it), being built on a branch of
  its own: the labels of blanks and a product's message words use it.
- Stage 30's text a person sends, for the Tradies text to go anywhere. Email works without it.
- The Jobs pack's work-order screens (`apps/screens/waiting/jobs/`), which are drawn and wait.

## Migrations and numbers

One migration: the table of a business's own words (`core_message_words`: message, channel,
version, subject, text, written by, written at). The build claims its block in
[`docs/parallel-work.md`](../parallel-work.md) when it starts. ADR 1470 (of 1470 to 1479) is kept
for this stage's decision.

## Suggested build order

1. The blanks: the contract (`packages/sdk/src/message-blanks.ts`, sharing routine mail's slot
   shapes and checks), the check, the install refusal, the host's own blanks, `messageBlank.list`.
2. Prepared messages: the declaration, the check, `preparedMessage.list`, `.get` and `.fill`.
3. The business's words: the migration, `preview`, `setWords`, `resetWords`, a product's words.
4. The screens: the messages group of a set-up page and the editor, after their frames are agreed.
5. Saved replies: the picker, `savedReply.fill` with a record, "Which visit?".
6. Journey messages: a signal object's blanks.
7. The first declarations: Jobs (asking for a time, a tenant not answering) and Bookings (the
   class's name and day for journeys and saved replies).

## Status

- **Step 1** — not built — needs: an owner decision — The blanks

- **Step 2** — not built — needs: step 1 — Prepared messages

- **Step 3** — not built — needs: step 2 — The business's words

- **Step 4** — not built — needs: step 3, the agreed frames — The screens

- **Step 5** — not built — needs: step 1 — Saved replies

- **Step 6** — not built — needs: step 1 — Journey messages

- **Step 7** — not built — needs: step 2, step 6 — The first declarations

## Questions for the owner

Each has the answer this draft assumes, taken as a working default on 2026-12-22. None is the
owner's decision until he gives it. Any of them can change without redoing the rest.

1. **Is this what "message blanks a pack declares" means?** This draft reads it as: the places in
   a message that fill themselves in (a name, a day, an address), declared by the pack that owns
   the record, for messages whose words the business can change. *Assumed: yes.*
2. **Should a pack also declare the messages themselves** (the Tradies text asking for a time),
   with starting words a business rewrites? *Recommended: yes.* Blanks with no declared message
   would leave the Tradies drafts as words in a screen, which a business cannot change.
3. **What is a blank called on a screen?** *Recommended: "blank"*, as in "Add a blank". It is the
   word in the request, and people say "fill in the blanks". Today's saved reply editor says
   "slots", which is a developer's word (U6). The code keeps `slot` where it has it.
4. **Where does a business change a message's words?** *Recommended: at the end of the slice's
   set-up page* (Jobs settings, then Messages), since each slice has one set-up page and the
   messages belong to its work. The other choice is one Messages page for the whole business under
   Settings.
5. **Who may change the words?** *Recommended: a human admin only*, as with the routine email
   switches. An AI may suggest words and a person saves them.
6. **May a business reword routine messages too** (a booking's confirmation)? *Recommended: later,
   as its own step, and yes.* Working default: it is left out of this stage and of its build order,
   and routine messages keep the pack's words, because it would change ADR 0590. The same store,
   editor and checks would do it, and ADR 0590 would be amended: its guarantee would become "words a
   human admin wrote from declared blanks" where it is "the pack's words" today. Texts are left out
   of tonight's work either way.
7. **May a business offer one of its own fields as a blank?** *Recommended: no, for now.* It is the
   free merge field stage 36 rejected, with a human admin's yes in front of it. If it is wanted, it
   is a human-only setting per field, never an AI's.
8. **How does a person mark words to leave out when a blank is empty** (", or Thu between 12 and
   2")? *Recommended: select the words and choose "Leave out when empty"*, drawn as a dotted
   underline. The saved form is routine mail's `[...]`. The mockup `a-blank-with-nothing-in-it`
   shows it.

## Risks

- **Two ways to declare the same field**, once as a routine slot and once as a blank. A later
  change lets a routine slot name a blank (`{ blank: "window" }`); until then the check warns when
  the two disagree on format.
- **The picker grows long** on a product with many packs. It lists only the blanks of the message's
  own object, and for a saved reply groups by object with search (E4).
- **A business writes words that read badly with an empty blank.** The preview fills from a real
  record, and the save names every blank that can be empty outside a part that is left out.
- **A changed label breaks saved words.** Words hold a blank's name, never its label, and a pack
  may not remove a blank that saved words use without a migration step that the check asks for.
