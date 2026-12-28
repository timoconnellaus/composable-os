# ADR 2441: Who is on a challenge's board

Status: accepted, 2026-12-27 (stage 184). Builds on
[ADR 2160](2160-people-choose-to-be-shown-to-each-other.md), whose **challenge boards** switch it reads.

## Decision

1. **Someone is on it only while all of this holds**, read together each time the board is asked for:
   they are in the challenge, they said yes to challenge boards, they are not a child
   (`isMinor`, whatever is stored), the challenge has its board on, and neither they nor whoever is looking blocked the other.
2. **Coming off is at the next read, everywhere.** Nothing copies the board. A first name and last
   initial, a picture they chose and a number are all it ever holds: no id of theirs, so nobody can be
   followed from one answer to the next.
3. **Only people in the challenge see it.** Someone under 18 is on no board and sees none.
4. **Places or bands.** Equal numbers share a place. In bands the answer says "20 or more", with no
   place and no number, and lists each band by name, so the order says nothing either.
5. **How many are on it is how many said yes**, never how many are in the challenge beside it on the
   same line.
6. **A shout-out names only those who made it and said yes to shout-outs**, and an adult. A person
   posts it, once. It is a post from then on: the names stay until staff take it down. Someone who
   changes their mind asks them to, and is in no later one.
7. **Whether someone may be shown at all is one piece of code** (`visibility/may-show.ts`), asked by
   posts, who's going and boards.

## Considered

- **Asking again for each challenge.** One switch, on Home and in Account, is easier to find when
  someone wants to come off.
- **Showing the person their place while hiding them from others.** "You're 14th" tells them others are
  ahead who may have come off for a reason. They see their own count.
