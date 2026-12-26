# ADR 2193: A person's chat with the business is in the inbox

Status: accepted, 2026-12-26 (stage 159). Builds decision 1 of
[ADR 1070](1070-a-chat-is-between-people.md) and amends
[ADR 0740](0740-conversations-messages-as-activities-and-private-conversations.md) (one more way a
conversation starts).

## Context

"Message the gym" must not make a second record of what a member and the gym said to each other. The
shared inbox already keeps their emails and web chats, with who answers and by when.

## Decision

1. **`core_conversation.kind` says what a conversation is.** `inbox` is every one until now. `app`
   is the one chat a person has with the business from the app. `direct` is a private chat
   ([ADR 2194](2194-a-private-chat-lasts-while-they-look-after-you.md)).
2. **There is one `app` chat for each person,** held by a unique index. It never closes for them:
   writing again opens it again in the inbox.
3. **Staff answer it in Inbox,** with `message.send`, beside the person's emails. The person sees the
   first name of whoever answered.
4. **The business can turn it off** (Settings, Inbox: Message the gym). Then nobody can write, and
   what was said can still be read.
5. **The same message sent twice is kept once,** by the name the phone gave it.

## Consequences

- Everything the inbox has works on it: search, assigning, the reply target, erasing a person.
- Two records of one person merged leave one chat, in order.
- It is words only. A photo to the gym goes by email until the inbox takes files from a member.
- Migration 2390 only adds. It is marked breaking all the same: a release before it does not know the
  kinds, and its inbox would list who has a private chat with whom. A rollback must not cross it.

## Considered

- **A table of the app's messages.** A second record of the same talk, with its own search, erase and
  merge to keep right.
