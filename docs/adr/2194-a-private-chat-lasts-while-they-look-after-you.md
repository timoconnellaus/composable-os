# ADR 2194: A private chat is open while they look after you

Status: accepted, 2026-12-26 (stage 159). Builds and amends
[ADR 1070](1070-a-chat-is-between-people.md).

## Context

ADR 1070 let a person keep writing to a coach who no longer looks after them, for as long as that
account is active, and let staff start a private chat with anyone they can find. The gym app plan
(piece 19) says "a coach who stops coaching someone can't open their chat". The two cannot both hold.

## Decision

1. **A private chat is open only while that staff account looks after the person now**
   (`core_person_carer`, or a shipped pack's `team`). It is asked at every read and every send.
2. **When it ends, the chat shuts for the staff member.** They cannot open it, and it leaves their
   list. The person can still read what was said, is told the chat is closed, and is pointed to the
   chat with the business. If the same person looks after them again, it opens as it was.
3. **Both sides start one by the same rule.** Staff cannot start one with somebody they do not look
   after, nor a person with other staff. A chat neither may open answers exactly as one that does
   not exist.
4. **Never with a child, on either side** ([ADR 2191](2191-a-childs-place-in-a-chat-is-their-parents.md)).
   So ADR 1070's reading by guardians has nothing to read, and is not built.
5. **The rest of ADR 1070 stands:** its messages are private to that account and left out of
   search, summaries, the assistant, MCP and automations; an admin opens one for a stated reason,
   for a day, at most 10 a day, and both people see who and why; a report sends the words the
   reporter chose. An admin never sees a report about themselves, and is not told there is one.
   Where they are the only admin, nobody else can read it: the report is kept until there is another
   admin, and the reporter is told that nobody has seen it (`readers` is 0).
6. **Who has it:** a staff account with `chat:private` (admins and members), and a pack role that is
   limited to the people its holder looks after and may read their texts (a gym's coach). The
   business can turn it off (Settings, Inbox).

## Consequences

- When someone's coach changes, the new coach starts with an empty chat.
- `inbox:chat`, which lets a coach answer the business's chat, is not built here. It stays in
  stage 85.
- The owner chose decision 2 on 2026-12-26: when a coach stops looking after a member, their chat closes
  for the coach. The rule is one function (`packages/core/src/chat/private.ts`).

## Considered

- **Leaving it open, as ADR 1070 had it.** A coach who left on bad terms, with an account not yet
  switched off, could go on writing to a member in private.
