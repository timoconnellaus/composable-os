# One way to write a text, for every product

Status: design and mock-ups, for the owner to review. No product code yet. 2026-12-22.

Asked for by the owner while watching the gym CRM mock-up "Text everyone on Enquiries", in three
messages the same day:

1. Make the text nicer to write (emoji and the like) and make it one shared set-up for text across
   every product, the tradies one included.
2. A text is always written in a chat window: every text to and from the person above, the new one
   at the bottom, as in WhatsApp.
3. It has to be everywhere, so say how it is made generic and built, and show it in several
   tradies screens.

## What it is

One part, the **message writer**, with two faces:

- **A conversation**: every text to and from one person, oldest at the top, and the box to write
  the next one under them. Used wherever a text goes to one person: the Inbox, a person's page, a
  card on a board, a tradies visit, a technician's phone.
- **The box alone**, with "As Aroha gets it" beside it: used where one message is written once for
  many people or for later (a campaign, an automation's text, a saved message, the wording of an
  automatic text). The preview there is still a conversation: a real person's chat with the
  message in its place at the end.

Mock-ups: `.kim/mockups/messages/`. The part itself is two files every page loads,
`message-writer.js` and `message-writer.css`; nothing about a text is drawn anywhere else.

| Page | What it shows | Recordings |
| --- | --- | --- |
| `1-the-message-writer` | The part by itself, in the gym's Inbox, desktop and phone | A chat with history · A first text · What an emoji costs · Add a detail · A saved message and a test · A chat on the phone |
| `2-a-gym-campaign` | One text for many people | Text many people · Check each chat before sending · The same box for an email |
| `3-tradies-texts` | Tradies screens, a plumber's and an electrician's, and Saved messages in Jobs settings | Agree a visit time · A tenant replies · Running late · An electrician's customer · Edit a saved message |

`sh .kim/walkthrough/messages/record.sh` records them again; `node .kim/walkthrough/messages/kit.mjs`
rebuilds the kit from the pages the code drew.

## What exists today

Read from the code on `main` (52f9f6184).

**Sending.** Only the host sends a text. `packages/gatekeeper-text` takes texts from the host's
own queues (routine messages, the phone check code) and refuses every other caller: "there is no
operation, tool or session call by which a person or an AI sends one" (ADR 0672). The provider is
swappable; only the stand-in exists, and Telnyx is chosen and parked (ADR 1310 decision 36). The
sender is a phone number (`TEXT_SENDER_NUMBER`), never a business name, which is what two-way
texting needs.

**The rules already built, which the writer reuses and does not rewrite:**

- Counting: `textSegments` in `packages/sdk/src/routine-mail.ts` knows the plain SMS alphabet, the
  characters that count twice, and the 160/153 and 70/67 limits. `textForm` swaps curly quotes,
  long dashes, the ellipsis and odd spaces for plain ones. `wrapText` puts the business's name
  first and "Reply STOP to stop" last. The same alphabet is copied in
  `packages/gatekeeper-text/src/text.ts`; one copy should go.
- A text is two parts at most (`TEXT_MAX_SEGMENTS = 2`), checked when a pack is loaded and again
  at the gatekeeper.
- Consent: `contactDecision` answers send or not, with the reason (no number, not textable,
  stopped, no consent, a child, and so on). STOP, START and HELP are handled. Quiet hours default
  to 9 pm to 7 am. A monthly spend limit is claimed before each send, with a price per text the
  business sets (ADRs 0673, 0675, 0676, 0678).
- Which number can be texted: one a person stands behind or that was checked by code (ADR 0673).

**Words with details in them, three ways today:**

| Where | Written as | Details |
| --- | --- | --- |
| Routine messages a pack declares (ADRs 0590, 0670) | `{class}`, `[ at {time}]` | Declared per message, with a longest length |
| Saved replies in the inbox (ADR 0749) | `{{person.firstName}}` | Three, fixed; email and chat only |
| Automations a business edits (ADRs 0800, 1020) | `{firstName}`, `{unsubscribe}` | Fixed; email only |

**Parts.** `packages/ui` has `TextMessage` (a bubble, ours or theirs) and `MessageDraft` (fixed
words with a send button), `Textarea`, `Popover`, `Command`, `DropdownMenu`, `SpendingLimit`. The
inbox has a reply box (`apps/app/src/components/inbox/composer.tsx`) with a saved replies menu;
its Send is off. There is no emoji picker, no count, no list of details to put in, no preview as
the person gets it, and no test to yourself.

**Screens that show a text today.** The jobs pack draws fixed drafts in sheets
(`packs/jobs/blocks/jobs-work-orders/view.tsx`, `jobs-schedule/move-view.tsx`,
`jobs-native-parts/my-day-view.tsx`); none sends. The gym has none in code; campaigns, texts in
the inbox and a text step in an automation are specified and not built (stage 36 steps 7 and 8,
stage 53 step 6, stage 82).

## What is stored for texts today, and what a full history needs

| | Today | Needed |
| --- | --- | --- |
| Automatic texts sent | A row in the routine message log, by kind, with its parts and price | The same text also on the person's conversation, marked with the kind that sent it |
| A person's own text | Nothing: it cannot be sent | A message on the person's conversation, with who wrote it |
| A campaign text | Nothing: campaigns are not built | One message per person, marked with the campaign |
| A reply from the person | Not read, not stored, unless it is STOP, START or HELP (ADR 0672) | Stored as a message, matched to the person by their number |
| Delivered or not | The gatekeeper's own receipt | The state on each message, updated from the provider |
| The conversation | `core_conversation` for email and chat only | Texts as a third channel (stage 36 step 8 already plans this) |

Stage 36's model already fits: a message is an Activity with a conversation, a direction, a
channel, an author (staff, the customer, or the host) and a delivery state. Two things are new:

1. **A source on every sent message**: written by a person, sent by an automatic kind, or sent by
   a campaign, with a reference to it. This is what the chat draws from.
2. **Every text is written there, whoever sent it.** Today a routine text only reaches the routine
   log. Without this the chat would miss most of what a person has been sent.

The chat is then a read: all text messages for one person, in order. Stage 36's "conversation"
(one exchange, with a status and an owner) stays for the Inbox's "needs a reply"; the window shows
all of a person's texts across them.

Two cases to settle when it is built: a number shared by two people (a parent and a child), where
a reply cannot say which of them it is for; and a reply from a number no person has.

## The design

### The conversation

- Their texts on the left, ours on the right, a quiet line for each new day.
- **Who sent ours is told apart by the bubble, not a label.** A text a person wrote is filled,
  with their name under it. A text sent by an automation or a campaign is outlined, with a small
  mark and its name under it (a lightning bolt and "Class reminder"; a megaphone and "Beginners
  block").
- "Delivered" is shown on the last text only. A text that did not go is outlined in red with the
  reason under it, and the box gives way to what fixes it ("Fix the number").
- **A first text** is the same window, empty, with "No texts with Hannah yet".
- A person who asked for no texts: the history stays, and the box is replaced by one line saying
  so. Nobody can type past it.

### The box

Three tools, a count and Send.

- **Emoji**: a small grid of the ones a business uses. On the phone app the phone's own keyboard
  has them, so the tool can be left off there.
- **Add a detail**: the person's first name, their next class, the time offered, a link to the
  quote. The list comes from where the box is (a gym member, a tradies visit) and shows this
  person's own value beside each. In the box a detail reads `{first name}` on a tint. The words
  are the product's own ("next class", "second time").
- **Saved messages**: the business's own starting texts, shared by the team, plus the ones a
  product ships with ("Offer two times", "Running late"). Choosing one fills the box; "Save this
  message" keeps the one just written.
- **Where saved messages are edited** (the owner, 2026-12-22): in Tradies, on a Saved messages
  page in Jobs settings, reached from Jobs settings and from "Edit saved messages" at the foot of
  the bookmark menu. The page lists them, with the ones the product ships marked "Starter". A
  starter can be reworded, and "Put back the original" undoes that; it cannot be deleted. A
  message has a name (required), the message (required) and "Written ready when" (optional): the
  moment a screen starts the box with it, such as arranging a first visit time or running late.
  Each is shown as a sample person gets it and can be tested on your own phone. The gym's page is
  the same one, reached from the Inbox in the mock-up; its home in the gym's settings is not
  settled.
- **Links are details.** "Free trial link" or "Quote link" goes in like a first name and arrives
  as a short link on the business's own address. A pasted long link is shortened the same way
  when it is sent. Public shorteners are avoided: carriers block some of them.
- **Where the box knows what is being said, it starts written.** Agreeing a visit time starts as
  the "Offer two times" message with both times in it; changing a time changes the text.

No bold, italics or headings: a text cannot show them, so the box does not offer them.

### The text as they get it

When what arrives differs from what was typed (a detail filled in, the business's name added, the
STOP line), the text appears in its place at the end of the conversation, outlined with dashes and
marked "Not sent yet". When there is nothing to add, the box is the preview and nothing is shown
twice.

### The count, without nagging

- A quiet "86 / 160" at the right of the box. Nothing else while it fits one text.
- Past one text it becomes "212 characters · 2 texts" in normal type, not red. For a campaign,
  "2 texts each".
- Curly quotes, long dashes and the like pasted from a document are swapped for plain ones as it
  is sent, so they never cost anything and nothing is said about them.
- An emoji makes a text hold 70 characters, not 160. The count changes to "/ 70" and that is all,
  unless the emoji is the reason it needs a second text. Then one line appears: "2 texts. Without
  💪 it fits in 1." with "Take it out". It goes when the text fits again.
- Two texts long is the most (the rule the host already keeps). Past it the line reads "This is 3
  texts long. The most is 2." and Send is off.
- Money is shown where it adds up: a campaign's check says "7 people · 1 text each · about $0.56",
  from the price per text the business has set. A single chat shows no money. (The 8 cents in the
  mock-up is a placeholder.)
- With details in it, the count is for the person it would be longest for.

### One text for many people

The recommendation, drawn in `2-a-gym-campaign`:

1. **Message step.** The box on the left. On the right, "As Noah gets it": Noah's own
   conversation with the new text at the end, and arrows to step through everyone it goes to.
2. **Check step.** The people it goes to, each with what was last said: "Replied today, not
   answered", "Texted yesterday", "Last text Tue 8 Dec", "No texts yet". Those in a conversation
   with the business in the last two days are listed first. Any row opens that person's chat with
   the text in place, and "Leave Leila out".
3. **After sending**, the text is in each person's conversation, marked with the campaign, and a
   reply lands under it. The sent campaign lists who replied; a row opens the chat.

In the mock-up Leila was booked into an 8 am trial the day before, and the campaign invites her
to a 9 am class that morning. Dana sees both texts together and leaves her out.

Not recommended: showing every chat before every send (too slow for 200 people), or only a
sample (it hides the people it would be awkward to text). The list with what was last said, and
the people mid-conversation first, scales to any number.

### Tradies

The same window, in `3-tradies-texts`:

- **Agree a visit time.** The office's panel keeps its times to offer; under them is the chat
  with the tenant. The first text is written from the two times. The tenant's answer arrives in
  the window, and the panel offers "Book the visit" for the time agreed. This answers the
  walkthrough's gap "nothing is drawn for a text that comes back".
- **A tenant replies.** The reply sits under the text it answers. "Offer another time" is a saved
  message.
- **A text that did not send.** In the conversation, with the reason and the fix.
- **Running late**, on the technician's phone. The text is written ready under the texts the
  customer has already had (booked, the day before, her note about the side gate). One press
  sends it; her answer comes back to the same screen.
- **Saved messages**, in Jobs settings, as above.
- **An electrician's customer.** A different business with no agency work: the customer asks
  about a quote under the automatic text that sent it. Nothing in the part knows the trade. The
  word for the person who does the work ("plumber", "electrician") comes from the trade's
  setting, into the saved messages and the automatic texts.

## Pictures, and richer channels, in Australia

Checked on the web on 2026-12-22. ACMA's own pages would not load, so its facts are from search
extracts of them and from provider guides.

- **Plain SMS**: 160 characters in one text, 153 in each part of a longer one; 70 and 67 once any
  character is outside the SMS alphabet, which every emoji is. Most emoji count as 2 of the 70; a
  family or a skin tone counts more. [Twilio: character limit](https://www.twilio.com/docs/glossary/what-sms-character-limit),
  [Twilio: segments](https://www.twilio.com/blog/what-the-heck-is-a-segment)
- **Cost**: about 5 to 8 Australian cents a part, by provider, so an emoji that tips a text into
  two parts doubles it. [Twilio AU pricing](https://www.twilio.com/en-us/sms/pricing/au),
  [ClickSend AU pricing](https://www.clicksend.com/au/pricing/au/)
- **Picture messages (MMS)** can be sent to Australian mobiles, from a number, at roughly 25 to 35
  cents each, four to seven times a text. Size limits differ a lot (450 KB to 5 MB).
  [Twilio: MMS in Australia](https://www.twilio.com/en-us/blog/products/launches/mms-australia-general-availability),
  [Kudosity: sending MMS](https://help.burstsms.com/s/article/44001077044-everything-you-need-to-know-about-sending-mms).
  Whether the chosen provider (Telnyx) sends MMS on an Australian number was not checked.
- **RCS** (a verified business name and logo, pictures, buttons, read receipts, no parts to
  count): Telstra turned it on in November 2026, Android first, iPhones on a recent iOS; Optus and
  Vodafone have given no date. One provider launched business RCS in Australia in December 2026,
  on Telstra only. Each business needs approval, which takes weeks, and no Australian price list
  is public. [Telstra: RCS](https://www.telstra.com.au/support/mobiles-devices/rich-communication-services),
  [Sinch launches RCS business messaging in Australia](https://itbrief.com.au/story/sinch-launches-rcs-business-messaging-in-australia),
  [Twilio: RCS onboarding](https://www.twilio.com/docs/rcs/onboarding)
- **Rules**: a marketing text needs consent, the sender's name and a way to stop that works; a
  text about a booking does not need the stop line. Since 1 July 2026 a business name used as the
  sender must be registered or the text is labelled "Unverified", and a name cannot receive
  replies, so a chat needs a number. [Twilio: Australia SMS guidelines](https://www.twilio.com/en-us/guidelines/au/sms),
  [ACMA: unregistered branded SMS](https://www.acma.gov.au/articles/2026-05/unregistered-branded-sms-be-labelled-unverified-1-july-acma-warns)

**Recommendation.** Build for plain SMS. Keep the stored message free of anything SMS-only, so a
later channel changes how it is sent and not how it is written. Pictures are a fourth tool for
later, once the provider is confirmed; the box would show the price beside the picture. RCS is
for later still, with SMS as the fallback: one carrier and no price list is not something to put
a small business on today.

## How email relates

Shared with email: the conversation (an email thread is the same window with wider bubbles and a
subject), details and how they are listed, saved messages, "as Aroha gets it", the test to
yourself, who is left out and why, and the Who, Message, Check steps of a campaign. The recording
"The same box for an email" shows a campaign switched from text to email: a subject appears, the
count goes, the box and its tools stay.

Not shared: the count and the two-text limit (text only), and formatting (email only). An email
body can carry headings, bold, pictures and buttons; the repo already has that shape and its
editor (ADR 0440, `apps/app/src/components/fields/rich-text-editor.tsx`). The plan is that the
email box is that editor with the message writer's tools on it, not a second set of tools. An
email editor is not designed here.

## How it is built

### Where things live

- **Logic** (`packages/sdk`, used by web, phone and host alike): counting and plain form (there
  already), filling details, and one list of details. A detail has a key, the product's word for
  it, a sample value, a longest length, and how it is read from a record. Packs declare details
  for their own records (jobs: the visit's time, the trade's word for the technician); the
  platform declares the person's and the business's. One way of writing them, `{key}`, as routine
  messages do; saved replies and automations move to it.
- **Parts** (`packages/ui`, with phone twins in the native base): `Conversation`,
  `MessageBubble` (today's `TextMessage` with the outlined, not-sent-yet and did-not-send looks),
  `MessageWriter`, `EmojiPicker`, the details menu and the saved messages menu. The box is a plain
  text field with details tinted behind the words, not a rich text editor, so web and phone behave
  the same and a detail half deleted is just text.
- **Operations** (`packages/core`): `text.thread` (a person's texts, both ways, with each one's
  source), `text.send` (one person; a person's own act, or an AI's draft held for a person),
  `text.preview` (words and people in; per person the filled text, its parts, and whether they
  are left out and why), `text.test` (to the sender's own checked number). Saved replies widen to
  texts and are called saved messages on screen. Campaigns stay stage 36's `campaign.*`, with
  `text.preview` behind the check.
- **A block** a pack places (`web-conversation`, `native-conversation`): the person, the record
  it is about, the text to start from, and a slot above the box for what the screen offers next
  ("Book the visit"). The block reads the thread and sends; the pack never calls the gatekeeper.
- **The host** keeps every rule: the gatekeeper gains one purpose for a person's text, with the
  same consent, quiet hours, cap and spend claim as today. Screens only show what `text.preview`
  says.

### Permissions and consent

- A new permission to send texts; reading a person's texts follows who can see the person.
- A one-to-one text checks that the number can be texted and has not stopped. It carries no STOP
  line and no name prefix (it is a person answering a person; saved messages say who is writing).
  A campaign needs the person's yes to news and offers, and carries both. An automatic text
  follows its kind, as now.
- Quiet hours: a text written in quiet hours is offered "Send at 7 am", with "Send now" only when
  the person has texted in the last hour.
- A technician's phone shows a customer's chat only for a visit that is theirs today.
- An AI may draft into the box. Sending stays a person's act, or is held for approval, as other
  outbound messages are (ADR 0238).

### Steps, in order, with a rough size

Sizes are for one build session: S is a day or less, M two to four days, L about a week.

| # | Step | Size |
| --- | --- | --- |
| 1 | Logic: fill details, the list of details, one syntax; drop the copied alphabet | S |
| 2 | Parts in `packages/ui` with previews in the workbench, web and phone; no sending | M |
| 3 | Storage: texts as a channel on conversations; every sent text written to the person's conversation with its source; replies received, matched and stored; delivery state (stage 36 step 8, widened) | L |
| 4 | Operations `text.thread`, `text.send`, `text.preview`, `text.test`; the gatekeeper's new purpose; approvals for an AI's draft | M |
| 5 | The conversation block, web and phone; the Inbox lists texts; the inbox's reply box becomes the message writer | M |
| 6 | The check (below) with today's screens as its baseline | S |
| 7 | Saved messages for texts, a product's starters, saved replies and automations moved to `{key}` | M |
| 8 | Tradies: the jobs pack's fixed drafts replaced by the block (work orders, arranging a visit, moving a visit, the technician's day) | M |
| 9 | Campaigns with the writer and the per-person check (stage 36 step 7) | L |
| 10 | The text step of an automation, and the wording of automatic texts (stage 53 step 6, stage 30 step 6), both the box alone | M |
| 11 | A real provider and the Australian number's set-up | Already planned (stages 30 and 73) |

Steps 1 and 2 can start now; they need nothing else. Step 3 is the one everything real waits on.

### Keeping new screens from making their own text box

`pnpm lint` already refuses a hand-written textarea (`scripts/check-shared-parts.mjs`). Added to
it:

- `MessageDraft` is retired once step 8 lands, and lint refuses a retired name.
- `text.send`, `text.preview` and `campaign.*` may be called only from the conversation block and
  the message writer. A screen that sends a text some other way fails.
- `MessageBubble` may be drawn only by `Conversation`, so a text is never shown outside its
  history.

### Docs, once the design is agreed

An ADR for "one message writer, and a person's texts as one conversation"; notes on ADRs 0672
(a person's text through the gatekeeper), 0749 (saved replies cover texts, one syntax) and 0670
(the two-text rule applies to every text); stage 36 steps 7 and 8 amended; `CONTEXT.md` gains
"message writer", "saved message" and "detail"; `docs/screen-patterns.md` gains the conversation
as a pattern.

## How the other two sets of mock-ups take it up

Both load `messages/message-writer.js` and `message-writer.css` and call `MW.chat`, `MW.thread`
and `MW.writer`. The copies of the kit in `messages/` (`kit.js`, `base.js`, `base.css`) go when
the branches meet; they were made so this branch did not edit the others.

**Gym CRM** (`../gym-crm-mockups`, `gym/crm`):

- `5-send-a-campaign`: the Message and Check steps become those in `2-a-gym-campaign`. The text
  field, the "First name" button and the phone picture go; so does the hand-made count. The stop
  line reads "Reply STOP to stop", the host's words, with the gym's name first.
- The Inbox in its sidebar is `1-the-message-writer`.
- A person's page and a card's sheet on a board gain the conversation, so texting an enquiry from
  the board is the same window.
- An automation's text (being drawn there now) is the box alone with "As Aroha gets it", as "A
  saved message and a test" shows.

**Tradies walkthrough** (`../tradies-walkthrough`, `trade/walkthrough`): its pages are the code's
own pages changed by small edits, so taking this up is one helper that swaps a page's fixed draft
for the conversation. The screens: arranging access (not contacted, texted and no answer, no
answer after two tries, the text did not send), booking a visit (the tenant did not get the
text), the work order's "tenant texted", moving a visit, a quote sent by text, asking before a
job costs more, chasing an overdue invoice, and the technician's "on the way" and "running late".
Its settings "the business can change the wording of any text it sends" and "texts name the
person coming" are saved messages and details. The office texting a technician for a photo is
staff to staff, which is chat between people (stage 85), not this.

## Choices that are the owner's

Each with a recommendation. Everything else above was decided and can be overridden.

1. **Many people: the list with what was last said, and any chat one press away.**
   Recommended as drawn. The other way is a sample of three chats, which is quicker to build and
   hides the awkward ones.
2. **Who can read a person's texts.** Recommended: anyone on staff who can see the person. A
   technician's phone shows a customer's chat only for their own visit that day, and the
   customer's reply reaches both the office and that technician.
3. **The longest text.** Recommended: keep two texts long (about 300 characters) everywhere, as
   the host does now. Longer is an email. The other way is to let a hand-written reply run to
   four.
4. **The business's name and the STOP line on a one-to-one text.** Recommended: neither on a text
   a person writes to one person; both on campaigns; automatic texts keep the name first. This
   reads like a person and matches the Spam Act's line between marketing and a message about a
   booking. Worth a check with whoever advises on that.
5. **Money in the box.** Recommended: the number of texts in the box, dollars only on a
   campaign's check and in settings.
6. **Pictures.** Recommended: not in the first build. Confirm the provider sends them on an
   Australian number, then add the fourth tool.
7. **RCS.** Recommended: not now. Look again when a second carrier has it and a price is public.

## Not drawn

- The Inbox beyond its list: who a conversation belongs to, closing one, notes. Stage 36 has
  them.
- Dark theme, and the phone app's own look for the Inbox. The pages were checked at 1280 and 390
  wide.
- An email written in the rich text editor.
- A reply that matches no person, and a number two people share.
