# Stage 85: Chat between people

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Inbox, Conversation,
Message, Private conversation, Looks after, Note level, Customer, Audience, Guardian and Dependant,
Pack role, Permission grant, Erase), ADR [1070](../adr/1070-a-chat-is-between-people.md) (the
decisions this stage builds, accepted); ADRs
[0740](../adr/0740-conversations-messages-as-activities-and-private-conversations.md) (conversations
and messages), [0112](../adr/0112-email-calendar-sync-service.md) (`private_to`),
[0830](../adr/0830-note-levels-kept-out-of-every-bulk-path.md) (rows kept out of every bulk path),
[0831](../adr/0831-looks-after-a-person.md) and
[0889](../adr/0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md) (looks after),
[0402](../adr/0402-staff-and-customers.md) (audiences), [0401](../adr/0401-platform-packs-screens.md)
and [0404](../adr/0404-behaviours-are-the-vocabulary.md) (rules live in the host),
[0540](../adr/0540-the-family-link.md) (guardians), [0600](../adr/0600-a-pack-role-and-its-grants-add-up.md)
(grants on a pack-role account), [0019](../adr/0019-audit-redaction-for-erasure.md) and
[0320](../adr/0320-erase-reaches-every-store.md) (audit redaction, erase) and
[1030](../adr/1030-live-updates-screens-and-the-live-session.md) (live updates); stages
[36](36-inbox.md) (the shared inbox and its chat), [56](56-client-notes.md) (who reads what about a
person), [83](83-live-session-tv-and-app.md) (the app, step 10), [30](30-notifications.md) (push)
and [48](48-my-account.md) (My account); code: `packages/core/src/inbox/index.ts`,
`packages/core/src/operations/inbox.ts`, `packages/core/src/operations/activity.ts` (`visibleTo`),
`packages/core/src/operations/carer.ts`, `packages/core/src/pack-role-looks-after.ts`,
`packages/core/src/ai/embedding.ts`, `packages/core/src/ai/summaries.ts`,
`packages/core/src/records/erase.ts`, `packages/core/src/operations/trash.ts`,
`packages/core/src/operations/person.ts` (merge), `packages/core/src/principals.ts`, migrations
`1050_inbox_conversations.sql` and `1430_inbox_activities.sql`.

Status: **spec agreed (owner, 2026-12-01).** Written from the owner's answers of that day; he
answered its four questions the same day, each as recommended (decisions 5 to 8), which agrees it.
Build may start.

Amended 2026-12-26 by stage [159](159-group-chats.md) (piece 19 of the gym app plan), which builds the
private chat, an admin's opening, reports and the app's screens:

- A private chat is open only while the staff account looks after the person now, for both of them
  (ADR [2194](../adr/2194-a-private-chat-lasts-while-they-look-after-you.md)). It replaces "a client
  keeps writing to a former coach while that account is active" (decision 5) and the rule that staff
  may start one with anyone they can find.
- Never with a child, so a guardian has none to read (decision 6).
- Group chats leave Out of scope: they are ADR
  [2190](../adr/2190-a-groups-people-chat.md)'s, in the Community pack.
- Left here: coaches answering the business's chat (`inbox:chat`, step 4) and live updates over a
  socket (step 6). Open chats are read again every few seconds instead.

## Goal

A customer opens the app and sees their chats. First the business's chat, by the business's name,
answered by whoever is on. Then a private chat with each staff member they talk to, such as their
coach, by that person's name. A private chat is read by its two people and nobody else. An admin
can open one chat, for a reason both people see. Either person can report a message to the
business. Nothing about a private chat reaches the assistant, search or a summary.

## What exists today (from the code, `main` at 2026-12-01)

**The shared inbox (stage 36 steps 1 and 3, built).** A conversation is `core_conversation`
(migration 1050): a Person (or an unknown email sender), a channel (`email` or `chat`), status,
assignee, category, what it is about, a private mark and reply times. Its messages are activities
of type `email` or `chat` pointing at it by `conversation_id` (migration 1430), linked to the
Person, so they are on the Person's timeline. Staff notes are `note` activities on the conversation
only. Only host code writes a message (`messageStatements`, `packages/core/src/inbox/index.ts`).
Readers are staff with `inbox:read` (admins, members, viewers); a pack-role account (a coach) reads
none of it, and no inbox permission is grantable (ADR 0740, stage 36 decision 5).

**The inbox's private mark is not a private chat.** `conversation.setPrivate` hides a shared
conversation from everyone but admins and its assignee. Admins read every conversation
(`readsEveryConversation`). The rule is written once, as SQL: `conversationReadable`,
`activityConversationReadable` and, for reads as nobody, `notInPrivateConversation`.

**Customer chat is not built** (stage 36 step 4): no `chat.*` operation, no chat block, no
Messages section in My account, no `message_unread`. Stage 36 planned `chat.mine`, `chat.send` and
`chat.markRead`, one open chat per customer, polled every few seconds.

**Every place a conversation's messages are read or indexed today,** and what keeps a private one
out:

| Path | Where | What leaves a private one out today |
| --- | --- | --- |
| The inbox list and a conversation | `operations/inbox.ts` (`inbox.list`, `conversation.get`) | `conversationReadable` (admins pass) |
| Activity reads: `activity.get`, `.listForRecord`, `.list`, `.getBody`, the approval simulation | `operations/activity.ts` (`visibleTo`) | `private_to` (nobody but its user) and `activityConversationReadable` (admins pass) |
| The `rec_*` views: `core_base_activities`, `rec_activity`, `rec_activity_link`, so `query.sql`, dashboards, `export.csv` and packs' reads | migration 1430 | `private_to IS NULL`, `level = 'staff'`, no private conversation |
| Search (`core_search_docs`) | triggers in migration 1430 | the same three tests |
| Embeddings | `ai/embedding.ts` | `private_to IS NULL`, `level = 'staff'`, `notInPrivateConversation` |
| Summaries | `ai/summaries.ts` | the same; a private mark deletes cached summaries |
| The daily digest | `apps/runner/src/notifications/deliver.ts` | reads no activities at all (ADR 0206) |
| Notices | `inbox/index.ts` (`inbox.reply`) | name the Person and the channel only, never words |
| The assistant and MCP | act as their user through the operations above | as their user; `query.sql` through the views |
| Webhooks and `syncEvent` triggers | `docs/architecture.md`, ADR 0173 | drop private activities |
| Erase, the Trash purge, merge | `records/erase.ts`, `operations/trash.ts`, `operations/person.ts` | delete or move a Person's conversations whole |

**Looks after has two sources.** `core_person_carer` (stage 56, ADR 0831): a staff account set by
a person with `people:link` on the Person's page. And a shipped pack's declared `team` (ADR 0889):
Programs' assignment names a `coach` while it is `generating` or `active`. Today the team is read
only one way, "whom does this account look after" (`pack-role-looks-after.ts`); the carer rows only
by the note scope (`visibility/notes.ts`). Nothing answers "who looks after this Person" from both.

**Other pieces.** A staff account is switched off with `user.deactivate` (and back with
`user.reactivate`); there is no hard delete. `FIXED_ROLE_CORE_GRANTS` (`principals.ts`) lists the
core permissions an admin may grant to a pack-role account (`people:cards`, `agreements:desk`). An
operation can leave words out of its audit row (`auditRedact`) and audit every read
(`auditReads`). There is no customer data export today. Push to the app is stage 30 step 4, not
built. Live updates are stage 83 step 1, not built.

## Decided by the owner (2026-12-01)

1. **"I think chat should be private when it's between two people. The coach is the person's coach
   at the time - if they switch coaches that's a new chat."**
2. **"I think there would be a generic [business-named] chat too - where any coach / admin could
   see."**
3. **On an admin reading a private chat: "Not routinely. An admin can open one chat for a stated
   reason; it is recorded, and both people can see that it was opened."**
4. **A client with two coaches: "one chat each. I don't think we inherently 'have a chat with a
   coach'. It's chats with people - some of or one whom happens to be the coach".**

His answers to this spec's questions (2026-12-01), each as recommended:

5. **A client may keep writing to a former coach** in their chat, after the coach changes, "while
   that staff member's account is active".
6. **A child's private chat:** "The child's guardians can read it (read only), and both people see
   that."
7. **An admin's opening shows both people "who, when and why".**
8. **Coaches get chat by default:** "Yes, both by default": the business's chat (`inbox:chat`) and
   private chats (`chat:private`). Email in the inbox stays closed to coaches.

What follows from his words. A chat is between people. That a staff member is someone's coach is a
fact about the two people, not a kind of chat. A new coach is simply a different person, so a
different chat. Nothing needs to "close". The coordinator's earlier assumption, in stage 83, that
an old coach chat closes to new messages is void.

## The design

### Two kinds of conversation

- **The business's chat.** Stage 36's shared inbox, channel `chat`. The customer sees it by the
  business's name (`org_name`). Any staff member who works the inbox reads and answers it, and each
  reply shows the first name of who wrote it. Notes, assignment and status stay staff-only, as
  stage 36 has them. One open conversation per customer, as stage 36 has it; to the customer it is
  one continuing thread.
- **A private chat.** Between one customer (a Person with a customer account) and one staff
  member. Shown by the staff member's name. Read by those two only. There is at most one per pair:
  if a client goes back to a former coach, they carry on in the same chat. Nothing closes.

### The record

**A private chat is a `core_conversation` of a new kind, not a new table** (ADR 1070, decision 2).

- `core_conversation` gains `kind` (`inbox`, the default and every row today; or `direct`) and
  `with_user_id` (the staff account; set only on `direct`), plus `started_by` (`person` or
  `staff`) and two read marks, `person_read_at` and `staff_read_at`.
- A trigger refuses a `direct` row that has no Person, no `with_user_id`, a channel other than
  `chat`, or any of the inbox's working parts (an assignee, a category, a reply due time, a private
  mark, a snooze, an unknown sender). A unique index on (`person_id`, `with_user_id`) where `kind =
  'direct'` keeps one chat per pair.
- **Its messages are `chat` activities with `private_to` set to the staff account,** pointing at
  the chat by `conversation_id`, and **linked to no record**, so they are on no timeline. The
  existing `private_to` rule already keeps them out of the `rec_*` views, search, embeddings and
  summaries for everyone, admins included (decision 3 of ADR 1070). `messageStatements` gains the
  direct case: it sets `private_to`, writes no link, and moves the read mark of whoever wrote. A
  trigger refuses an activity in a `direct` conversation whose `private_to` is not the chat's staff
  account, or that is linked to a record, so the rule the bulk paths rely on cannot be skipped.
- **Why the same record and not a new kind beside it:** one message writer, one erase, one merge,
  one set of customer chat operations, and the R2 and retention rules messages already have. A
  separate table would be a second design of rows kept out of bulk reads, which ADR 0830 asks us
  not to add. The `kind` column and `private_to` are two guards, so one mistake does not open a
  chat.
- **General:** no pack, no gym word. "Coach" appears only in the gym product's words and in the
  Programs team that makes someone look after a client.

### Who may start a private chat with whom

| Who | May | Why |
| --- | --- | --- |
| A staff member holding `chat:private` | start a chat with any Person who has a customer account and whom they can find (`person.find`) | Staff already see their customers; a coach messages any client, as any coach may now work with any client (stage 83 decision 8) |
| A customer | start a chat with a staff member who looks after them and holds `chat:private` | Their coaches, and anyone set on their page to look after them. Not anyone on staff |
| A customer | write in any private chat that exists with an active staff account | The chat is between the two people. A coach change does not end it (decision 1) |
| A customer | nothing more | Anyone else on staff is reached through the business's chat |
| A customer and another customer | nothing | Out of scope |

- **`chat:private`** is a new core permission: hold private chats with customers. Admins and
  members by role; grantable by a human admin to any staff account, a pack-role account included
  (`FIXED_ROLE_CORE_GRANTS`). The gym product gives it to every coach by default. Viewers do not
  hold it.
- **"Looks after", one answer from both sources.** A host function, `staffLookingAfter(person)`:
  the accounts on a live `core_person_carer` row for the Person, and those named in a staff field
  of a live record of any shipped pack's declared `team` about the Person (Programs: the active
  assignment's `coach`). One statement, a `UNION` of each source, as `looksAfterWhere` does the
  other way. Read on every call, never cached.
- A staff member who stops looking after a client (a new coach is set) keeps their chat with them.
  The client may still write in it (decision 5). The new coach is another person: their chat is a
  new one, which either of them may start.
- A client with two coaches has one chat with each (decision 4).

### Privacy, enforced by the host

**Only the two people read a private chat.** The rule is in the host, never in a block:

- **The chat operations are the only way in.** They are for people only (`actors: ["human"]`)
  and off MCP. A customer reads only chats whose Person is theirs. A staff member reads only chats
  whose `with_user_id` is their own account, while it is active.
- **Every activity read leaves out a direct chat's messages for everyone,** the staff member
  included: `visibleTo` and `activityConversationReadable` gain "not in a `direct` conversation".
  So an assistant or an MCP client acting as the staff member reads nothing of it.
- **The inbox leaves out direct chats for everyone, admins included:** `conversationReadable`
  gains `kind = 'inbox'`, and `readsEveryConversation` no longer passes a direct chat. Every
  `conversation.*` and `message.*` operation answers "not found" for one.

How each path in "What exists today" is kept out:

| Path | How a private chat stays out |
| --- | --- |
| `inbox.list`, `conversation.get` and every inbox write | `kind = 'inbox'` in `conversationReadable`, for admins too |
| Activity reads and the approval simulation | `private_to` (no admin passes it) and the new "not direct" test, so not even the staff member's own assistant |
| The `rec_*` views, `query.sql`, dashboards, `export.csv`, packs' reads | `private_to IS NULL` (existing), which the write trigger makes certain for every direct message |
| Search | the search triggers' `private_to IS NULL` (existing), the same way |
| Embeddings and summaries | `private_to IS NULL` (existing), plus `notInPrivateConversation` widened to direct chats |
| The daily digest | reads no activities; a test keeps it so |
| Automations, webhooks, `syncEvent` | a message is written by host statements, so it makes no record event; webhooks drop private activities |
| The audit log | the send operations leave the text out (`auditRedact: ["text"]`); a message's own row is never in an audit diff |
| Notices | no words of a message, ever (below) |
| Live updates | the socket says "changed" and a topic number, never data (ADR 1030) |
| Logs and errors | carry no message text |
| Erase, purge, merge | below |

**Notices reveal no content.** A new message tells the other person:

- the staff member: an in-app notice, type `chat.message`, "New message from <first name>",
  linking to the chat. Its email or Slack copy says only "You have a new private message" and the
  link;
- the customer: push, once stage 30 step 4 is built, saying "New message from <first name>" and
  no words. Until then, the contentless email of stage 36 ("You have a new message, sign in to
  read it"), at most one an hour.

### An admin opening one chat

The owner: "Not routinely. An admin can open one chat for a stated reason; it is recorded, and both
people can see that it was opened."

- **Finding the chat.** On a Person's page an admin sees, under Chats, the staff members the Person
  has a private chat with and the date of the last message. Never a word of it. `chat.between {
  personId }` (staff, `chat:open`, read) answers that list. It lists one Person's chats; there is
  no list of every chat.
- **`chat.open { chatId, reason }`**: staff; permission **`chat:open`**, held by admins by role,
  **not grantable**; `actors: ["human"]`; off MCP; risk `write`. The reason is 10 to 500
  characters. Refused when the admin is one of the two people (they read it already), when an
  opening by them is still live, and after 10 openings by that admin in a day (`chat_open_limit`).
  One chat per call: no batch, no list, no automation, no AI.
- **The record.** `core_chat_opening`: the chat, the admin, the reason, opened at, ends at (24
  hours later), ended at and by. Its audit row holds the reason (the admin's words, not the
  chat's). Kept as long as the chat is.
- **What it lets the admin do.** Read the whole chat, old and new messages, until it ends, through
  `chat.get` (which audits each read by an admin, `auditReads`). Read only: no sending, no
  reporting for someone, no deleting.
- **How long.** 24 hours, or until the admin ends it (`chat.endOpening`). A second look needs a new
  opening and a new reason.
- **How both people see it.** The opening writes a line into the chat, in the place a message would
  go, that both people see: "<admin's name> opened this chat on <date> to read it. Reason:
  <reason>." Both are told: the staff member by a notice, the customer by push (or the contentless
  email until push is built). The line is part of the chat and goes with it on erase.

### When a staff member leaves or is switched off

- **`user.deactivate`:** the chat stays readable to the customer, with a line at the end: "<first
  name> is no longer at <business>. Write to <business> instead", linking to the business's chat.
  The customer can no longer write in it, and cannot start a new one with that account.
- **The staff side:** nobody reads it. Not the next coach, not an admin, except by an opening. It
  is not handed over: the next coach is another person, with another chat.
- **`user.reactivate`:** the chat is theirs again, as it was.
- **A staff member who is also a customer** (three hats) chats as a customer through their customer
  account. The two accounts are never one chat.

### The customer erased, deleting their account, or asking for a copy

- **`me.deleteAccount`:** the account is switched off at once (ADR 0402). The staff member still
  reads the chat until staff erase the Person, and can no longer write in it.
- **Erase (`person.erase`) and the Trash purge:** a Person's private chats go with their other
  conversations (`conversationsOf` already finds every conversation of the Person, of any kind),
  with every message, opening line and read mark. Openings go by the chat's foreign key. Reports
  are below.
- **Merge:** a Person's private chats move to the survivor. If both had a chat with the same staff
  member, the duplicate's messages move into the survivor's chat (in time order) and the empty chat
  is deleted, so the one-per-pair rule holds.
- **A copy of their data:** there is no customer data export yet. When one is built, it holds the
  customer's private chats whole, both sides, since they were one of the two people. Never a report
  or an opening's audit row.

### A child and their guardian

A dependant (ADR 0540) may have their own customer account, for example a teenager with the app.
Safeguarding practice in sport is that staff do not hold one-to-one private messages with children.

- **Decided (decision 6):** a private chat with a minor (a live dependant, or a Person with the
  minor mark) is readable by each of their live guardians as well, read only. Both the child and
  the staff member see, at the top of the chat, "<guardian's name> can read this chat". A guardian
  whose link ends stops reading it at once.
- A guardian writes as themselves, in their own chats; about their child they choose the child as
  what it is about in the business's chat (stage 36).
- A guardian is a customer reading through the seam's guardian scope (`visibility/guardians.ts`),
  never a staff reader. An opening is still an admin's only.

### Safeguarding and reporting

- **`chat.report { messageId, include, note }`**, both audiences (the customer and the staff member
  in the chat), a person only, rate-limited. `include` is how many of the messages before it to
  share: 0 by default, up to 10. The screen shows the reporter exactly what will be shared before
  they send it.
- **What a report is.** `core_chat_report`: who reported, when, their note, and a copy of the
  reported message and the ones they chose (author's first name, time, words). Admins read the copy,
  never the chat: a report is not an opening. It is the reporter's own disclosure of messages they
  were one of the two people in.
- **Who reads it.** Admins (`chat:reports`, admins by role, not grantable), in a Reports list on the
  admin's Chats screen, through `chat.reports` and `chat.reportGet` (each read audited). Admins are
  told by a notice, `chat.reported`, that names neither person nor words.
- **The other person is not told.** A report about someone must not warn them. If an admin then
  needs more, they open the chat, which both people see.
- **Erase.** A report is deleted with either Person's erase, unless the business has set a report
  retention period (Settings → Inbox; none ships). With one, it is kept detached, the erased
  Person's name replaced by "[erased]", until the period ends, as stage 56 keeps evidence notes.
- **The AI** never reads a report.

### Retention

Private chat messages are kept as the business chat's are (stage 36: the deployment's activity
retention). No automatic deletion ships. Openings are kept as long as their chat. Reports as above.
What a business must keep, and for how long, is for it to confirm with its accountant or lawyer.

### The operations

| Operation | Audience | Who may | Risk |
| --- | --- | --- | --- |
| `chat.mine` (the business's chat first, then my private chats by latest message, each with unread count) | customer | own | read, `live: true` |
| `chat.list` (my private chats, latest first, unread counts) | staff | `chat:private` | read, `live: true` |
| `chat.get` (one chat's messages, newest page first, a cursor) | customer, staff | one of its two people, a guardian (decision 6), or an admin with a live opening | read, `live: true`, `auditReads` for an admin |
| `chat.send` (in the business's chat, or in a private chat by id) | customer, staff | one of its two people; the business's chat as stage 36 says | write, `auditRedact` |
| `chat.start { personId \| userId, text }` | staff (`personId`), customer (`userId`) | as "Who may start" | write, `auditRedact` |
| `chat.people` (who I may start a chat with) | customer | own | read |
| `chat.markRead` | customer, staff | one of its two people | write |
| `chat.report` | customer, staff | one of its two people | write |
| `chat.between { personId }` (whom a Person has private chats with, no words) | staff | `chat:open` | read |
| `chat.open`, `chat.endOpening` | staff | `chat:open`, a person only, off MCP | write |
| `chat.reports`, `chat.reportGet` | staff | `chat:reports`, a person only, off MCP | read, `auditReads` |

Every `chat.*` operation is `actors: ["human"]` and off MCP. Opening the customer ones is the
reviewed change ADR 0402 asks for. A runtime extension may not declare any `chat.*` operation, as
for the inbox's. Customer calls are rate-limited (20 messages a minute, 4,000 characters a
message). Text only in this stage.

**Permissions** (core, `principals.ts`): `chat:private` (admins, members; grantable, also to a
pack-role account), `inbox:chat` (below), `chat:open` and `chat:reports` (admins only, not
grantable). No AI actor holds any of them with any grant.

### Coaches in the business's chat

The owner: the business's chat is one "where any coach / admin could see". Today a coach (a
pack-role account) reads nothing of the inbox (stage 36 decision 5).

- **`inbox:chat`**, a new core permission: read and answer the inbox's `chat` conversations (take,
  reply, note, close), not email, not a conversation marked private unless it is theirs. Admins and
  members already do this through `inbox:read` and `inbox:work`. Grantable by a human admin to a
  pack-role account (`FIXED_ROLE_CORE_GRANTS`).
- **The gym product gives `inbox:chat` and `chat:private` to every coach by default** (decision 8).
  A product declares a role's default grants (`grants` on the product's role, stage 81's product
  definition); they are applied when a human admin gives someone the role, and an admin may turn
  either off for one person.
- Each reply shows the staff member's first name to the customer, as stage 36 decided.

### The screens

**Customer, app and website** (base-layer blocks over one headless hook and the typed client):

- **Chats** (`native-chats`, `web-chats`): the business's chat first, by its name, then private
  chats by the latest message, each with the person's name, photo if any, the last message's time
  and an unread count. "New chat" lists `chat.people`. A member with no one looking after them sees
  the business's chat and no "New chat".
- **A chat** (`native-chat`, `web-chat`): messages in order; in the business's chat each staff
  reply with its writer's first name; system lines (an opening, someone leaving, a guardian who
  can read) shown apart from messages; the box to write, hidden when the customer cannot write;
  "Report" on a long press or a menu.
- In My account (stage 48), the Messages section is the Chats list, and the `message_unread`
  attention kind counts both kinds.

**Staff, app** (native blocks, built from `native-base` parts):

- **Chats** (`native-staff-chats`): my private chats with unread counts; with `inbox:chat`, the
  business's chat above them, opening the chat conversations of stage 36 step 9's native inbox.
- **A chat**: as the customer's; "Message" on a client's page starts one (`chat.start`).

**Admin, web** (core screens): on a Person's page, Chats (`chat.between`, metadata only) with "Open
for a reason"; the opened chat read only, with the time left; Reports, a list and one report.

Each names its screen kind (screen standards): the lists are day's-work screens (D6, "it updates
when someone else changes it", met by live updates), a chat is a record page.

**Unread counts** come from the read marks: a private chat's `person_read_at` and `staff_read_at`
against its latest message; the business's chat's customer mark against its latest staff reply.

**Live updates** (stage 83 step 1): each conversation is a topic (`conversation C`), and a
Person's chat list a topic (`chats P`) for the customer and the staff member in each of their
chats. A send announces both. The room says "changed"; the app re-reads `chat.get` or `chat.mine`,
which check everything again. Until step 1 is built, an open chat polls every 5 seconds (slower
when hidden) and a list every 60, as stage 36 decided.

## What changes in stage 36

Stage 36 gets a dated note (2026-12-01):

- **Step 4 is still the business's chat,** and this stage builds on it. Its customer operations are
  shaped as this spec says from the start: `chat.mine` answers a list of chats (the business's
  first), and `chat.send` names the chat. Step 4 builds them for the business's chat only; step 2
  here adds private chats to the same operations and blocks. Its blocks are this spec's `*-chats`
  and `*-chat`.
- **Decision 5 changes:** a pack-role account may now answer the business's chat, by the grant
  `inbox:chat`. Email and the rest of the inbox stay closed to it.
- **"Chat between a coach and a client (#145)"** leaves its Out of scope: it is this stage.
- **The private mark stays** what it is: a shared conversation only admins and its assignee see. It
  is not a private chat.

## Out of scope

- Customer-to-customer chat, staff-to-staff chat. (Group chats are stage 159.)
- Photos, files and voice messages; editing or deleting a sent message.
- Typing indicators, presence, read receipts shown to the other person.
- A staff member's AI reading or drafting in a private chat ("Draft with AI" stays the inbox's).
- Handing a private chat to another staff member.
- Chat with someone who has no customer account (they get email through the inbox).
- A customer data export (not built anywhere yet; this spec says what it will hold).

## Acceptance criteria

1. **Step 1, the private chat in the host.**
   - Migration 1690: `core_conversation` gains `kind`, `with_user_id`, `started_by`,
     `person_read_at`, `staff_read_at`; the trigger and the unique index of "The record";
     `core_chat_opening`; `core_chat_report`; the trigger that holds every direct message to
     `private_to` and no link. No remake of `core_activity`, its views or its search triggers.
   - `messageStatements` writes a direct chat's message with `private_to` and no link.
   - `conversationReadable`, `activityConversationReadable`, `notInPrivateConversation` and
     `visibleTo` leave direct chats out for everyone; every inbox operation answers "not found".
   - `staffLookingAfter(person)` from both sources, one statement.
   - Permissions `chat:private`, `inbox:chat`, `chat:open`, `chat:reports`; `chat:private` and
     `inbox:chat` in `FIXED_ROLE_CORE_GRANTS`.
   - Erase, purge and merge as "The customer erased"; the merge of two chats with one staff member.
   - Tests, one per path in the table: a direct chat's message is absent for an admin, another
     member, the staff member's assistant and an MCP client in `activity.get`, `.listForRecord`,
     `.list`, `.getBody`, search, `query.sql` over `rec_activity` and `rec_activity_link`,
     `export.csv`, embeddings, summaries and the digest; `inbox.list` and `conversation.get` do not
     find it for an admin; a second chat for one pair is refused; erase leaves no row; merge makes
     one chat.
2. **Step 2, private chats.** Needs stage 36 step 4.
   - `chat.mine`, `chat.list`, `chat.get`, `chat.send`, `chat.start`, `chat.people`,
     `chat.markRead`, as the table says; `auditRedact` on every text; rate limits.
   - Tests: a coach starts a chat with a client they do not look after; a customer starts one with
     their coach and is refused for another staff member; a customer writes in a chat after their
     coach changes (decision 5); a switched-off staff account's chat is readable to the customer and
     closed to their writing, and readable by nobody on staff; reactivating gives it back; another
     customer cannot read or write it (each surface); a guardian reads a minor's chat (decision 6)
     and stops when the link ends; no AI actor reaches any `chat.*` operation; no audit row holds a
     message's words.
3. **Step 3, opening and reports.**
   - `chat.between`, `chat.open`, `chat.endOpening`, `chat.reports`, `chat.reportGet`,
     `chat.report`; the opening line in the chat; notices to both; the daily cap; the 24 hours.
   - Tests: an admin reads only with a live opening, and nothing after 24 hours or after ending it;
     each read audited; a member with every grant cannot open; an AI actor and MCP cannot; one chat
     per call; the eleventh opening in a day refused; both people see the line with the reason; a
     report holds exactly the chosen messages and the other person is not told; a report is not an
     opening (the admin cannot read the chat through it).
4. **Step 4, coaches in the business's chat.** `inbox:chat` reads and works chat conversations and
   nothing else of the inbox; the product's default grants for a role, applied when an admin gives
   the role; the gym product gives coaches `inbox:chat` and `chat:private`. Tests: a coach with it
   reads and answers chat, never email or another's private-marked conversation; without it, nothing.
5. **Step 5, the screens.** The customer's and staff's blocks, web and native, with previews
   (`apps/screens/previews/`); the admin's Chats on a Person, the opened chat and Reports. Each names
   its screen kind and is built from shared parts.
6. **Step 6, live updates and notices.** Needs stage 83 step 1. The topics; `live: true` on the
   reads; `chat.message` and `chat.reported` notice types; the contentless email; push once stage 30
   step 4 is built. Tests: a send tells exactly the other person and carries no words; a socket
   frame never holds a message.
7. **Step 7, docs, e2e and the site.** One e2e journey: a member and their coach chat privately, an
   admin opens it for a reason and both see the line. `CONTEXT.md` (Private chat, Opening, Chat
   report; Conversation and Private conversation told apart), `docs/architecture.md`, the inbox's
   docs overview, the generated docs; `SITE.md` checked.

## Dependencies

- Stage 36 step 4 (the business's chat for customers) before step 2.
- Stage 83 step 1 (live updates) for step 6; until then, polling.
- Stage 30 step 4 (push) for push in step 6; until then, the contentless email.
- Stage 81 (products) for the product's default grants in step 4; until it is built, the gym preset
  (stage 79) gives them.
- Stage 56 (built to step 2): `core_person_carer` and the note scope's shape.
- Stage 83 step 10 wires this stage's blocks into the app; it needs step 5 here.

## Migrations and numbers

Block **CP** in [`parallel-work.md`](../parallel-work.md): migrations 1690 to 1709, ADRs 1070 to
1079. Block CO (migrations 1670 to 1689, ADRs 1060 to 1069) is being claimed by PR #609 at the same
time, so this takes the one after it. ADR 1070 is this spec's. Migration 1690: step 1's. It
touches `core_conversation` and adds a trigger on `core_activity`; it does not remake
`core_activity`, so the ordering rule of migration 1430 does not bind it.

## Suggested build order

| # | Step | Where |
| --- | --- | --- |
| 1 | The private chat in the host | `packages/db`, `packages/core/src/inbox/`, `operations/activity.ts`, `principals.ts`, erase and merge |
| 2 | Private chats | `packages/core/src/operations/` (`chat.*`), the typed client |
| 3 | Opening and reports | `packages/core/src/operations/`, notices |
| 4 | Coaches in the business's chat | `principals.ts`, `operations/inbox.ts`, the product's role grants |
| 5 | The screens | `blocks/`, `apps/app` (admin), `apps/screens/previews/` |
| 6 | Live updates and notices | `packages/core`, the live room, `notifications/types.ts` |
| 7 | Docs, e2e and the site | docs, `apps/app/e2e`, `apps/marketing` |

Step 1 first. Steps 3 and 4 can run beside step 2 once step 1 is in. Step 5 after 2 and 3.

## Decided by this spec, open to override

- **A private chat is a `core_conversation` of kind `direct`,** its messages `chat` activities with
  `private_to`, linked to no record.
- **One chat per pair, never closed.** Coming back to a former coach carries on the old chat.
- **Staff start with any customer they can find; customers start only with those who look after
  them,** and use the business's chat for anyone else.
- **"Looks after" is both sources,** carer rows and pack teams, read on every call.
- **Every activity read leaves a direct chat out, the staff member's included,** so no assistant
  acting as them reads it.
- **An opening lasts 24 hours, read only; at most 10 a day per admin;** `chat:open` is admins'
  only and not grantable.
- **An admin sees that a Person has a chat with someone, and when they last wrote,** never words.
- **A switched-off staff member's chats** stay readable to the customer and closed to writing; not
  handed over.
- **A report copies up to 10 earlier messages the reporter chooses;** only admins read it; the other
  person is not told.
- **Notices name the sender's first name and never a word;** emails and Slack copies not even the
  name.
- **Text only;** no AI in a private chat, not even the staff member's own.

## Risks

- **A path that reads activities and forgets the rule.** Two guards (`private_to`, held by a
  trigger, and the kind), the one-seam tests, and a test per path in step 1. A new path that reads `core_activity` directly
  must take `notInPrivateConversation`.
- **Safeguarding.** One-to-one messages between staff and young people. Decision 6 (guardians read a child's chat), the
  report and the opening are the safeguards. What the law asks of a business is for it to confirm.
- **Openings as a habit.** The cap, the time limit and the line both people see keep it rare. Every
  opening is in the audit log with its reason.
- **A former coach messaged by an ex-client** (decision 5). The report and the business's chat
  remain.
- **Cost:** the chat list is a fixed number of statements however many chats there are
  (statement-count tests, as the inbox has).

## Status

Spec agreed (owner, 2026-12-01). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — built — PR #PRNUM — The private chat in the host (stage 159, ADR 2194)

- **Step 2** — built — PR #PRNUM — Private chats

- **Step 3** — built — PR #PRNUM — Opening and reports

- **Step 4** — not built — needs: step 1 — Coaches in the business's chat

- **Step 5** — built — PR #PRNUM — The screens: the app's, a person's page and Settings, Inbox

- **Step 6** — not built — needs: step 2, stage 83 step 1 — Live updates over a socket (the
  notices are built, stage 159)

- **Step 7** — not built — needs: step 5, step 6 — Docs, e2e and the site

## Questions for the owner

None open. His answers to the four questions are decisions 5 to 8 under "Decided by the owner".
