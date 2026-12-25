# Stage 98: Text history and the message writer

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Text history, Message
writer, Saved message, Detail, Conversation, Routine message), ADR
[1320](../adr/1320-a-persons-texts-as-one-history.md) (the decisions this stage builds); ADRs
[0672](../adr/0672-the-text-gatekeeper.md), [0673](../adr/0673-which-number-is-textable.md),
[0675](../adr/0675-consent-to-be-contacted.md),
[0670](../adr/0670-routine-messages-text-and-push-on-the-routine-mail-path.md),
[0740](../adr/0740-conversations-messages-as-activities-and-private-conversations.md) and
[0749](../adr/0749-saved-replies-inbox-categories-and-the-inbox-screens.md); the plan
`.kim/plans/2026-12-22-message-composer.md` and the mock-ups in `.kim/mockups/messages/`; stages
[30](30-notifications.md) (routine texts) and [36](36-inbox.md) (the inbox); code:
`packages/core/src/routine-mail/texts.ts`, `packages/core/src/contact/`,
`apps/runner/src/connections/modules/text.ts`, `packages/gatekeeper-text/`,
`packages/core/src/operations/saved-reply.ts`, `packages/sdk/src/routine-mail.ts`.

Status: **spec agreed (owner, 2026-12-22).** The owner approved the design and asked for the build
the same day, on a branch, with nothing live until he says so. Seven choices in the plan were not
answered; each is built as recommended and listed under "Questions for the owner".

## Goal

A staff member opens a person and sees every text the business has sent them and every text they
sent back, oldest at the top, as in a chat app. They write the next one underneath, with emoji,
details such as the person's first name, and the business's saved messages. The same window is
used in every product: the gym's Inbox, the check before a campaign goes, and the Tradies screens
for any trade.

## What exists today

The plan's "What exists today" section, read from `main` at 52f9f6184, is the record. In short:
only the host sends a text, and only its routine messages and phone check; replies other than
STOP, START and HELP are dropped; the routine log clears a text's words once it is decided; saved
replies cover email and chat; the jobs pack draws fixed drafts that send nothing.

## Decided by the owner (2026-12-22)

1. One message writer for every product, with the full history always shown.
2. Every text, in and out, is stored on the person with what sent it.
3. Staff can text a person, through the existing consent, quiet hours and limits.
4. Saved messages extend saved replies. Tradies edit theirs on a page in Jobs settings; the
   bookmark button in the chat opens them.
5. Every form shows which fields are required and which are optional, as a grey word after the
   label. Wherever a person is added: first name required, last name optional.
6. Tradies must work for every trade.
7. Nothing goes live, no real text is sent and no paid service is set up until he says so.

## The design

The decisions are ADR 1320's; this section says what each step builds.

### The history (`core_text_message`)

One row per text. Columns: `seq` (the order stored), `id`, `person_id` (null only for a reply
matched to nobody), `direction` (`in`, `out`), `body`, `source` (`person`, `staff`, `campaign`,
`follow_up`, `program`), `source_ref`, `source_label`, `author_user_id`, `status` (`scheduled`,
`sending`, `sent`, `delivered`, `failed`, `received`), `error`, `keyword` (`stop`, `start`, `help`
on a reply that is one), `segments`, `cost_minor`, `number_hash`, `from_number` (an unmatched reply
only), `external_key` (unique), `provider_ref`, `send_after`, `occurred_at`, `delivered_at`,
`created_at`, `updated_at`.

- **Routine texts.** `settleRoutineText` writes the row when a claimed text is sent or fails:
  `follow_up` when the routine row came from an automation, else `program`; the label is the
  message kind's title. A receipt updates both the routine row and the history row.
- **Replies.** The gatekeeper passes every verified reply on with its words. `applyTextEvent`
  stores it, matched as ADR 1320 decision 6 says, and still applies STOP and START.
- **Reading.** `text.thread` returns a person's texts in order, each with its source, the staff
  member's name for a staff text, its state, and whether the person can be texted now and why not.

### Sending (`text.send`)

Input: the person, the words, and `when` (`now` or `after_quiet_hours`). The checks and their
order are ADR 1320 decision 10. Each refusal has a code the writer shows in place of the box:
`no_number`, `not_textable`, `stopped`, `texts_off`, `too_long`, `quiet_hours` (with the time it
may go), `day_limit`, `month_limit`, `not_set_up`. Details (`{first name}`) are filled by the host
before the count. A scheduled text is sent by the minute's step once quiet hours end, with every
check asked again.

### The parts (`packages/ui`)

`Conversation` (the bubbles, day lines, who sent ours told apart by filled or outlined, the state
on the last text, a failed text with its reason), `MessageWriter` (the box, the count, Send, and
what replaces the box when the person cannot be texted), `EmojiPicker`, the details menu and the
saved messages menu. Counting is `textSegments` from `packages/sdk`, the same code the host uses.

### Where it is used

- **The gym's Inbox**: a text conversation opens the person's whole history.
- **The campaign check**: `text.preview` gives, per person, the filled text, its parts, whether
  they are left out and why, and what was last said. Campaigns themselves are stage 36 step 7.
- **Tradies**: the jobs pack's fixed drafts become the conversation block. The technician's word
  comes from the trade's setting, so nothing names a plumber.

### Saved messages

`core_saved_reply` takes `text` in its channels. A text one is held to two texts long when saved.
A product's starters are seeded with a key; a reworded starter can be put back and not deleted.
Tradies: a Saved messages page in Jobs settings.

## Out of scope

- A real provider and the Australian number (stages 30 and 73, ADR 1310 decision 36).
- Sending a campaign (stage 36 step 7) and the text step of an automation (stage 53 step 6).
- Pictures and RCS (plan, questions 6 and 7).
- A technician reading a customer's chat on their phone for their own visit (question 1).
- The phone app's twins of the parts.

## Acceptance criteria

1. A routine text that is sent is in the person's history with its source and its words; one
   refused before its claim is not.
2. A reply is stored with its words on the person it is matched to, under the text it answers.
3. A person's texts read back in the order they happened, in and out together.
4. The same delivery applied twice stores one text.
5. STOP is stored, stops every later text to the number, and `text.send` to that person is
   refused with `stopped`. START lifts it.
6. Two organisations on one host never see each other's texts, even for the same number.
7. A viewer, a pack-role account, a customer and an AI caller are refused by `text.thread` and
   `text.send`.
8. `text.send` refuses each case in the list above with its code, and sends nothing.
9. A text written in quiet hours is scheduled and goes when they end.
10. No test sends a real text: the stand-in provider only.
11. Erasing a person deletes their texts; merging two people moves them.

## Migrations and numbers

Block **DI** in [`parallel-work.md`](../parallel-work.md): migrations 1890 to 1899, ADRs 1320 to
1329. ADR 1320 is this spec's. Migration 1890: step 1's table. Migration 1891: step 4's (the inbox
channel and saved messages).

## Suggested build order

1. **The text history in the host.** The table, the routine texts and replies written to it,
   matching, `text.thread`, the two permissions, erase and merge.
2. **A staff member's text.** `text.send`, the gatekeeper's `person-text` purpose, quiet hours and
   scheduled texts.
3. **The parts.** `Conversation`, `MessageWriter`, the emoji, details and saved messages menus, in
   the workbench.
4. **The Inbox, saved messages and the campaign check.** Text conversations in the gym's Inbox;
   saved replies widened to texts; `text.preview`.
5. **Tradies.** The jobs pack's drafts replaced by the conversation block; the Saved messages page
   in Jobs settings.
6. **Docs, e2e and the site.**

## Status

Spec agreed (owner, 2026-12-22). Each build step changes its own line here (CONTRIBUTING.md,
Working in parallel).

- **Step 1** — built — commit a249c5956 — The text history in the host: migration 1890 (`core_text_message`), ADR 1320; routine texts and every reply written to the person's history; `text.thread`, `text.unmatched`, `text.assign`; `texts:read` and `texts:send`; erase deletes a person's texts and merge moves them

- **Step 2** — built — commit a249c5956 — A staff member's text: `text.send`, the gatekeeper's `person-text` purpose and `sendPerson`, 20 texts a day to one number, quiet hours (refused with the time, or scheduled and sent by the minute's step); the stand-in provider only

- **Step 3** — built — commit 8496acaef — The parts: `Conversation`, `MessageBubble`, `ConversationHead`, `Chat` and `MessageWriter` (emoji, details and saved messages menus, the count, what replaces the box) in `packages/ui` and the web base layer; counting and filling in `@composable-os/client` (`measureText`, `fillTextDetails`, the texts hooks); `FieldNeed` for required and optional (screen standard E2); previews and pictures

- **Step 4** — built — commit 8496acaef — needs: step 2, step 3 — The Inbox, saved messages and the campaign check: the `web-conversation` block (`PersonTexts`, `TextsInbox`, `SavedTexts`, `TextCheck`); the Inbox's Texts tab and its Saved messages page; `text.people`, `text.preview`, `text.saved.*`; migration 1891

- **Step 5** — built — commit 8496acaef — needs: step 3, step 4 — Tradies: the jobs pack's Texts and Saved messages screens (`jobs-texts`), its moments and starters; every pack screen is given the texts hooks. The fixed drafts inside the generated work order, schedule and my-day views are not replaced (Deviations)

- **Step 6** — in progress — branch `timoconnellaus/text-messages-build` — needs: step 5 — Docs, e2e and the site. Built: the docs pages and pictures, and the Inbox texts journey at desktop and phone width (`apps/app/e2e/texts.spec.ts`). Not built: the site

## Deviations

Recorded as built on 2026-12-22, for the owner to accept or change.

- **Texts in the Inbox are a tab, not a conversation channel.** The spec said a text conversation
  in the Inbox opens the person's history, and planned `text` as a channel of
  `core_conversation` (migration 1891). Built instead: the Inbox has a Texts tab that lists the
  people the business has texts with (`text.people`), as the agreed mock-up draws it. A person's
  texts never end, so they have no status, nobody they are assigned to and no reply target, which
  is what a conversation record is. Assigning a text thread to a staff member is therefore not
  built. Migration 1891 is the saved messages' columns only.
- **Saved messages have their own operations.** They are rows of `core_saved_reply` that fit the
  `text` channel, as decided, but read and written by `text.saved.*` under `texts:read` and
  `texts:send`, in the `{detail}` form. The inbox's saved replies keep `{{slot}}` and never list
  one. Moving saved replies and automations to `{key}` (the plan's step 7) is not built.
- **Details are the host's three.** `{first name}`, `{business name}` and `{my first name}`. A
  pack cannot declare its own yet (a visit's time, a link to a quote, the trade's word for the
  person who comes), so no starter uses one and no text names a trade. Links as details and
  shortening a pasted link are not built.
- **The jobs pack's generated views keep their fixed drafts.** The work order sheet, moving a
  visit and the technician's day are generated from `design/apps/trade.figcraft`; lint refuses a
  hand edit, and the FigCraft server did not connect. Tradies gets the chat as two Jobs screens
  (Texts, Saved messages) from the shared block. Replacing the drafts in those views, the "Book
  the visit" slot above the box, and the box starting written from a visit's times wait on the
  design file. `MessageDraft` is not retired.
- **Note, 2026-12-23:** those views are hand-owned code now and take a hand edit (ADR 1830), so the
  drafts no longer wait on a design file.
- **The new parts are not in the FigCraft library.** They were agreed as HTML mock-ups; each is
  listed in `design/parts-checks.json` (`codeOnly`) with that reason.
- **No phone twins.** The native parts and block are out of scope here, so a technician's phone
  has no chat (and the strictest read gives a technician none in any case). The web chat is built
  for a phone's width as the agreed mock-up draws it ("A chat on the phone"): the list and the
  chat take turns behind Back, the tools are larger, a menu opens above the box.
- **The chat's head shows the person's number and a call button**, as the mock-up draws it:
  `text.thread` returns the person's first phone number as it was typed (`person.number`).
- **Local development has the fake text provider** (`apps/app/node/dev.mjs`: `TEXT_PROVIDER=fake`
  and a sender number from the range kept for fiction), so the end-to-end journey
  (`apps/app/e2e/texts.spec.ts`) can make the text connection and send. It runs only on localhost
  and sends nothing.
- **The independent review's fixes (2026-12-22, ADR 1320's second amendment).** The audit log no
  longer holds a text's words; erasing a person deletes the unmatched replies from their numbers,
  and a delivered reply's webhook event is emptied; an unmatched reply is deleted after 30 days
  (`UNMATCHED_TEXT_KEEP_DAYS`); a reply goes only to someone who holds the number now; a
  scheduled text is checked again when it goes; a text stuck as sending is settled after 10
  minutes (`SENDING_GIVE_UP_MINUTES`). A reply with half of an emoji is stored (the half
  becomes U+FFFD), and the client counts a text from `@composable-os/sdk/text-count`, which
  imports nothing. Left for before texts go to a real provider: a run-time refusal of the
  stand-in provider (issue #932) and a lock on the day's limit of 20, which sends started in the
  same instant can pass (issue #931).
- **Not built from the plan:** `text.test` ("Send a test to me"), an AI's draft into the box, the
  lint rule that only the conversation block may call `text.send`, a real campaign (stage 36
  step 7: `TextCheck` and `text.preview` are ready for it), and the product's set-up calling
  `text.saved.starter` (the gym's and a trades product's starters are written, not yet seeded:
  no trades product exists, and the gym's wording is the owner's to agree).

## Questions for the owner

Each is built as recommended; say which to change.

1. **Who can read a person's texts.** Built: the strictest version, admins and members only
   (`texts:read`), no viewers, no coaches or technicians, no AI caller. The plan's recommendation
   is wider: anyone on staff who can see the person, and a technician for their own visit that
   day. **Answered on 2026-12-22 ("Yes, let coaches") and built:** a coach also
   reads the texts of the people they look after, and nobody else's. For the security review:
   - **What opens.** `text.thread`, and only it, to a pack role that reads people's basics
     (`people: "basics"`) and holds a looks-after limit (ADR 0889): the gym's coach, Bookings'
     and Programs' parts together (`PACK_ROLE_TEXTS`, `packages/core/src/pack-roles.ts`). No new
     way to see people: the limit is the one the coach's records and notes already use, read on
     every call, so it ends when the assignment does.
   - **Who is refused.** A person the coach does not look after, and a person who does not
     exist, both read as not found. A pack role with no looks-after limit, a viewer and every AI
     caller are refused as before. `texts:read` is still not grantable.
   - **Read only.** A coach's role sends nothing to a person today, so it is given no box
     (`writer` is null), and `text.send`, `text.people`, `text.preview`, `text.unmatched` and
     `text.saved.*` stay closed to it.
   - **Tests.** `apps/runner/test/programs-coach.test.ts` (their own person, another person,
     the closed operations, an AI and a viewer, the reach ending with the assignment) and
     `packages/core/test/text-history.test.ts` (two gyms).
   - **Not built.** No screen shows a coach these texts yet: the coach's page for a person
     needs a drawn and agreed frame first. The technician's own-visit rule waits for Tradies.
2. **Many people.** The list with what was last said, any chat one press away.
3. **The longest text.** Two texts long, everywhere.
4. **The business's name and the STOP line.** Neither on a staff member's text to one person;
   both on campaigns; automatic texts keep the name. Worth a check with whoever advises on the
   Spam Act.
5. **Money in the box.** The number of texts in the box; dollars only on a campaign's check and
   in settings.
6. **Pictures.** Not in this build.
7. **RCS.** Not now.

Decided by this spec, open to override:

- A text is a table of its own, not an activity, so it is not on the timeline, in search or in
  what the assistant reads (ADR 1320 decision 3).
- A reply from a shared number goes to the person last texted at it; one matched to nobody is
  kept for an admin to assign (decision 6).
- The host now keeps the words of every text and reply until the person is erased.
- A staff member's texts have their own limit of 20 a day to one number; the five a day of
  automatic texts is unchanged and counted apart.
