# ADR 2090: Records people make for each other to read

Status: accepted, 2026-12-25 (stage 149). Adds to
[ADR 0244](0244-visibility-enforced-at-one-seam.md) (one visibility seam),
[ADR 0439](0439-what-a-customer-reads-through-their-own-records.md) and
[ADR 0447](0447-the-signed-in-scope.md) (what a customer reads beside their own
records).

Amended 2026-12-26 by ADRs [2190](2190-a-groups-people-chat.md) and
[2191](2191-a-childs-place-in-a-chat-is-their-parents.md) (stage 159): a circle may have a `message`
part, a group's chat, under the same rules as a post in that group. A group's member may be there for
a child, and is never the child.

## Context

Until now a customer read their own records, records shared with everyone signed in, and records
their own point to. Nothing let one customer read what another made. Community needs that: a
member's post is read by other members, or by the people of one group and nobody else.

It is the first place where a mistake shows one member's words, or who they are, to another. So
which posts a person reads cannot be left to a pack's tool or a screen.

## Decision

1. **A `circle` declaration** (`packages/sdk/src/circle.ts`). One extension's objects make one
   circle, each naming its part: `post`, `reply` (comments, likes), `report`, `block`, `pause`,
   `group`, `member`. Only shipped extensions and an organisation's own may declare it.
2. **The seam decides, for every door** (`packages/core/src/visibility/circle.ts`). A customer reads
   another's post only when all of this holds:
   - they take part: they hold a live plan or pass (where the business asks for one) and are not
     a child, by the host's one answer to that (`isMinor`);
   - the business has it switched on, or the post is the business's own;
   - the post is for everyone, or in a group they are in;
   - it was not removed;
   - they did not report it, and its open reports are fewer than the business's number;
   - neither of the two blocked the other.

   A reply is read by whoever reads its post, by the same rules. A list, a count, a record by its
   id, a relation in a write and a pack's tool all read through this one source, so a picture
   shared on a post can ask the ordinary question: can this caller read this record?
3. **Nobody learns who made it.** The maker's column is empty on every row but the caller's own.
   The contract check refuses a circle that lists it, or any relation to a person. Others see a
   first name and the first letter of the last, which the host copies when the record is made. A
   like is counted and never listed.
4. **The host fills what nobody may choose:** the shown name, who made what is reported, and who is
   blocked. A person blocks by naming a post, a comment or their own report. They are never given
   an id.
   A read-only field with a default (the kind of a post, its state) is filled from the default when
   a customer's tool makes the record. A value they send for one is still refused.
5. **Closed until asked.** Taking part needs reads, and a scope is worked out without any. So the
   seam reads it first (`readyCircle`) and keeps it for that call. A source built without it holds
   the caller's own records only. A new way of reading that forgets to ask shows too little, never
   too much.
6. **Hidden is worked out, not stored.** A post is hidden while enough of its reports are open.
   Closing the reports shows it again with its likes and comments. Nothing has to notice the second
   report and change the post, so two reports sent at the same moment cannot miss each other.
7. **Erasing a person** deletes what they made in a circle. It deletes the blocks of them and the
   reports of what they wrote too: both are about nobody after that. The maker is optional only
   because the business posts there too.

Two reads for a pack's tools: `circle.standing` (does this caller take part, and which settings
apply) and `circle.replies` (how many likes and comments, and whether one is the caller's).

## Consequences

- No core table and no migration. A group's people are the pack's own records.
- Each read of a feed asks up to four questions per post (group, reports, blocks, the caller's own
  report). The pack declares the indexes for them.
- The name on a post is the one its maker had when they made it.
- A person whose plan ends keeps their own posts and can delete them. Others still see those posts.
- Staff who take part as members are blocked like anyone else. The business's own posts have no
  maker, so nobody blocks the business.
- Piece 04 of the gym plan brings dates of birth and a parent's yes. The seam asks `isMinor`, so it
  follows that change without one of its own. Until then nobody marked as a child takes part, at
  any age.

## Considered

- **A core table of who may read what.** It would have to be kept in step with every join, block,
  report and lapsed plan. A missed update would show a post to the wrong person.
- **Filtering in the pack's feed.** The first other door (a count, an AI, a relation) would not
  have the filter.
- **A `hidden` state on the post, as the plan wrote it.** It needs something to move it at the
  second report and back again, and it can be out of step with the reports.

## Amended 2026-12-25 (stage 156, ADRs [2160](2160-people-choose-to-be-shown-to-each-other.md) and [2161](2161-one-feed-read-where-it-is-kept.md))

- A `post` part may name `from`, the time it shows from: before it, and with none, only its maker and
  staff read it. It may name `photos`, its photo fields and the business's setting that lets people
  use them.
- A `pause` part may name `shows`, where a person chose to be shown to others. Only they set those.
- Others may now see a maker's picture beside what they read (`circle.pictures`), and who is going to
  a class among those who said yes (`circle.going`). Still never whose either is.
