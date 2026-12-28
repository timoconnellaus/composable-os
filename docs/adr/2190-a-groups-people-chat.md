# ADR 2190: A group's people chat in the circle

Status: accepted, 2026-12-26 (stage 159). Adds to
[ADR 2090](2090-records-people-make-for-each-other.md) (records people make for each other) and
amends [ADR 0862](0862-the-equipment-pack.md) (read-only fields a tool sets once).

## Context

Stage 149 gave a business groups, and posts in them. Its people now want to talk in one: who is
coming, what to bring, a photo of the route. A chat message has the same readers as a post in that
group, the same reports and the same blocks. What differs is that it answers another message, that
its writer can take it back with a line where it stood, and that the business may close a chat or
write in it alone.

## Decision

1. **`message` is one more part of a circle** (`packages/sdk/src/circle.ts`), and a `group` may say
   it has a `chat`: a boolean field for whether it is on, and one for whether its people write. The
   seam holds a message to the rules of a post in that group. No tool or screen decides who reads.
2. **A chat is closed in three ways, all worked out at the read:** the business's setting is off,
   the group's own chat is off, or the group is archived. Closed, nobody outside the business reads
   or writes in it. What was said is kept, and opens again as it was.
3. **A person leaves a chat by the seam's own answer.** When their plan ends, or they leave the
   group, they stop reading it at the next read. What they said stays for the others.
4. **Taking a message back empties it.** The writer moves it to the state the circle calls `gone`,
   and its words and photo go with that move. It is the one change after a message is made: an
   update that does anything else to one is refused, and so is a second one. `takenBack` is set by
   the seam and by nothing a caller sends.
   No log keeps what was said (`said` in the circle): an audit row says that the words changed, and
   never the words. A report holds the one copy, for whoever checks it.
5. **The business's own people are never hidden by a count of reports,** and nobody blocks them. A
   report on what they said still reaches To check.
6. **A message is said once.** The phone names it before it is sent. The name is unique, so the
   same message sent again (no signal, two taps, two phones) is the one already there.
7. **Reading is asked again every few seconds** while a chat is open, and less often for the list.
   There is no socket and no new server. `circle.chats` answers, for up to 50 chats at once, the
   last message and how many are new.

## Consequences

- No core table for group chats: messages and how far each person read are the pack's records.
- An open chat costs one small read every few seconds for each phone that has it open.
- Any business may use it. A trades business can have a chat for its strata committee as a gym has
  one for its run club.
- **Deleting old messages** takes the words, the photo and the name, and the copy in an answered
  report. A message with a report nobody has answered waits until it is. The queue that sends alerts
  holds a message's record for up to 30 days, which nobody reads; the shortest time to keep is a month.
- Staff read every group chat. The house rules say so.

## Considered

- **Group chats as conversations of the inbox.** A conversation is with one person, and everything
  about it (assignee, reply target, erase, merge) says so.
- **A live socket.** Stage 83 plans one. A few seconds is quick enough for a run club, and an alert
  reaches whoever has the app shut. The hooks can move to it with no change to a screen.
- **Deleting the record.** Replies to it would point at nothing, and people would not know why the
  talk jumps.

**Amended 2026-12-27** (stage 183): a group can be for an event. Whoever holds a ticket is in it (a child's
parents, never the child), a ticket given up takes them out, and it closes the night after the event. This
is a part of the pack that needs Ticketing.
