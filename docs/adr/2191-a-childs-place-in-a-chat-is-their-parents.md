# ADR 2191: A child's place in a chat is their parent's

Status: accepted, 2026-12-26 (stage 159). Adds to
[ADR 2090](2090-records-people-make-for-each-other.md) and
[ADR 0540](0540-the-family-link.md) (guardians), and uses the host's one answer to "is this a child"
([ADR 2040](2040-a-date-of-birth-and-who-is-a-child.md)).

## Context

A children's class needs a chat: no class on Monday, bring a hat. The people who read that are the
parents. A child must not be in it, nor be found by anyone looking for somebody to add or message.

## Decision

1. **Nobody who is a child is ever a group's member.** The host refuses the record itself
   (`assertNoChildJoins`), whoever writes it: a tool, staff, an import, an automation, an AI.
2. **A parent has the place, and it says which child for.** A member may name a child (`for`). The
   place counts only while that child is a live dependant of theirs and, where the business asks for
   a plan, while the child holds one. A parent needs no plan of their own, and reads that group and
   nothing else of the circle by it.
3. **One question, `circle.whoJoins`, turns people into who joins.** A grown-up gives themselves. A
   child gives their live parents and guardians. A child with none gives nobody. Bookings that fill
   a class type's group ask it, and so does the search staff add people with.
4. **So a child is in no picker.** Staff who look for "Leo" are offered Leo's parents, "Here for
   Leo".
5. **A chat with a child's place in it is a children's chat.** It says "Parents and coaches are in
   this chat. Children aren't." at the top. Photos are off in it for every business, with the
   warning to have a lawyer look, until the business turns them on.
6. **Nobody has a private chat with a child, or the business's chat as one** ([ADR 2194](2194-a-private-chat-lasts-while-they-look-after-you.md)).
   Someone found to be a child later has theirs shut at the next read.

## Consequences

- A child who turns 18 is asked for themselves from that day. Nothing is moved: the parent's place
  stops counting when the family link ends.
- Two parents each have a place. What one reads or mutes is their own.
- The other people see a parent's name and never the child's. Staff see both.

## Considered

- **Children in the chat, hidden from others.** One missed filter would show a child to a stranger.
  A record that cannot exist needs no filter.
- **A separate object for a class's parents.** It would be a second group with the same rules.
