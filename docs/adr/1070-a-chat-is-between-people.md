# ADR 1070: A chat is between people

Status: accepted, 2026-12-01 (stage 85's spec,
[`docs/stages/85-chat-between-people.md`](../stages/85-chat-between-people.md), agreed by the owner
that day: he answered its four questions as recommended, so a client keeps writing to a former
coach while that account is active, a child's guardians read the child's private chats, an opening
shows both people who, when and why, and coaches get both chats by default). Builds on ADRs [0740](0740-conversations-messages-as-activities-and-private-conversations.md)
(conversations and messages), [0112](0112-email-calendar-sync-service.md) (`private_to`),
[0830](0830-note-levels-kept-out-of-every-bulk-path.md) (rows kept out of every bulk path),
[0831](0831-looks-after-a-person.md) and [0889](0889-a-pack-role-limited-to-the-people-its-holder-looks-after.md)
(looks after), [0402](0402-staff-and-customers.md) (audiences), [0540](0540-the-family-link.md)
(guardians), [0600](0600-a-pack-role-and-its-grants-add-up.md) (grants on a pack-role account) and
[1030](1030-live-updates-screens-and-the-live-session.md) (live updates). Once built,
it amends ADR 0740 (a pack-role account may answer the business's chat; a second kind of
conversation) and ADR 0402 (the reviewed opening of the private chat operations to customers),
each with a dated note.

Amended 2026-12-26 by [ADR 2194](2194-a-private-chat-lasts-while-they-look-after-you.md) (stage 159,
which builds it): a private chat is open only while that account looks after the person now, for
both sides, and never with a child, so decision 4's "may write in any chat that exists" and decision
10 are not built. [ADR 2193](2193-a-persons-chat-with-the-business-is-in-the-inbox.md) is decision
1's chat with the business. Decision 9 (`inbox:chat`) is not built yet.

## Context

Stage 36 gave a business one shared inbox. Its chat is with the business: any staff member with
the inbox reads it and answers. Stage 83 put chat in the one app and first described a second kind,
"a private chat with their coach".

The owner then said what he meant (2026-12-01). "I think chat should be private when it's between
two people." "I think there would be a generic [business-named] chat too - where any coach / admin
could see." On an admin reading a private chat: "Not routinely. An admin can open one chat for a
stated reason; it is recorded, and both people can see that it was opened." And, asked which coach
a client with two coaches chats with: "one chat each. I don't think we inherently 'have a chat with
a coach'. It's chats with people - some of or one whom happens to be the coach".

So there is no "coach chat". A chat is between people. That a staff member is someone's coach is a
fact about the two people, not a kind of chat. A new coach is a different person, so a different
chat, and nothing needs to close.

## Decision

1. **A customer has two kinds of conversation.** The business's chat (stage 36's shared inbox, by
   the business's name, any staff with the inbox reading and answering, each reply showing who
   wrote it), and private chats, each between the customer and one staff member.
2. **A private chat is a `core_conversation` of a new kind, `direct`,** naming one Person and one
   staff account. There is at most one per pair, kept for as long as both exist. It has none of the
   inbox's working parts: no assignee, status, category, reply target or private mark. General: no
   pack and no gym word.
3. **Its messages are `chat` activities with `private_to` set to the staff account,** and linked to
   no record. So the existing rule that keeps a private activity out of the `rec_*` views, search,
   embeddings and summaries keeps them out too, with no new exclusion in those paths. On top, every
   activity read leaves out a direct chat's messages for everyone, the staff member included. Only
   the chat operations read them, and those are for people only, never on MCP.
4. **Who may start one.** A staff member holding `chat:private` may start a chat with any Person
   who has a customer account and whom they can find. A customer may start one only with a staff
   member who looks after them (a live `core_person_carer` row, or a live record of a shipped
   pack's declared team naming them), and may write in any chat that exists with an active staff
   account. A customer cannot write to any other staff member; they use the business's chat.
5. **Nobody reads a private chat routinely but its two people.** Not other staff, not admins, not
   the assistant (the staff member's own included), MCP, automations, search, embeddings,
   summaries, the digest or notices. A notice carries no words of a message.
6. **An admin may open one chat, for a stated reason** (`chat.open`): `chat:open`, held by admins
   only and not grantable; a person only; off MCP; one chat per call; at most 10 a day per admin.
   The opening is a row (who, when, why, until when), read only, ending after 24 hours. Both people
   see in the chat who opened it, when and why, and are told.
7. **When a staff account is switched off,** its chats stay readable to the customer, who can no
   longer write in them and is pointed to the business's chat. On the staff side nobody reads them,
   except by an opening.
8. **A report is the reporter's own disclosure.** Either person may report a message to the
   business. The report copies that message, and the messages before it that the reporter chose to
   include (up to 10), into a report only admins read. The other person is not told, an admin
   included (ADR 2194, decision 5).
9. **Coaches may answer the business's chat.** A new core permission, `inbox:chat`, reads and
   answers the chat conversations of the shared inbox and nothing else of it. It is grantable to a
   pack-role account (beside `people:cards` and `agreements:desk`). The gym product gives it, and
   `chat:private`, to every coach by default.
10. **A child's private chat is readable by the child's live guardians,** read only, and both
    people see that it is.

## Why

- **One record for both kinds** keeps one message writer, one erase, one merge and one set of
  customer chat operations. A second table of messages would need its own erase, merge, retention,
  R2 bodies and notices, with each one a place to get wrong.
- **`private_to` is the house design for "one staff account only"** (ADR 0112), and ADR 0830 asks
  for no second design of rows kept out of bulk reads. Every bulk path already leaves `private_to`
  rows out, and admins do not get past it. The kind on the conversation is a second guard, not the
  only one.
- **Activity reads leave direct messages out even for the staff member,** because an assistant or
  an MCP client acts as its user. Reading only through human-only chat operations is what makes
  "never the AI" true.
- **Starting by relationship** stops a customer writing to anyone on staff. Starting from the staff
  side needs no relationship, because staff already see their customers.
- **An opening shown to both people, with its reason,** is what the owner asked for. A time limit,
  a daily cap and one chat per call stop it becoming routine reading.
- **A report copies, not opens.** The reporter shares what they choose, which was theirs to read,
  so nothing is read that neither person chose to show.

## Consequences

- `conversationReadable`, `activityConversationReadable` and `notInPrivateConversation`
  (`packages/core/src/inbox/index.ts`) leave `direct` conversations out for everyone, admins
  included. The inbox's operations answer "not found" for a direct chat.
- Merging two Persons who each have a chat with the same staff member moves the messages into one
  chat.
- A runtime extension may not declare any `chat.*` operation, as for the inbox's.
- The live room of stage 83 gains a topic per conversation; nothing else travels on the socket.

## Considered

- **A "coach chat" tied to the looked-after relationship,** closing when the coach changes. The
  owner's words rule it out: chats are with people.
- **The inbox's private mark** (`conversation.setPrivate`). It hides a shared conversation from
  most staff but shows it to every admin. It is the wrong rule for two people.
- **A separate message table.** Safer by being unknown to every path, but a second design of
  everything messages already have. Refused for decision 3.
- **An admin reading without the people being told,** for safeguarding. The owner's words say both
  see it. A report is the path for a worry, and it is the reporter's to make.
