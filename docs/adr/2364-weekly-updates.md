# ADR 2364: Weekly updates in Programs

Status: accepted, 2026-12-26 (stage 176). Builds on ADRs
[2360](2360-a-private-record-sent-to-someone-who-may-answer.md) to
[2363](2363-a-staff-members-name-and-a-settings-words-in-routine-mail.md),
[2080](2080-alerts-to-the-businesss-own-app.md) and [1360](1360-one-program-builder-clients-and-online-programs.md).

## Context

A coach wants a client's answer to a few questions each week, to reply, and to know when someone has
stopped answering. The client wants it done in a minute, and read by that coach alone.

## Decision

1. **Three objects.** `programs.update` is what is asked: the questions, how often, the day and the
   hour. `programs.updatedue` is one asked for on a day: waiting, sent, missed or excused, and never what
   was answered. `programs.updateanswer` is the answers and the reply, private to the client and the coach
   it was sent to. So what happens by itself reads the second and can read no answer.
2. **The questions are copied onto each one due, and kept with each answer.** Changing them changes the
   next one and nothing already asked or sent.
3. **Each one is made up to a day ahead** and the client is told at 8 in the morning of the day it is due. A new one
   set up for today is asked at once. Only the newest of each can be sent; an older one is closed. A late
   one is marked late and still ends the run of missed ones.
4. **Who is asked.** A client with a coach. For a whole membership plan, everyone on it who has a coach; a
   client with updates of their own is asked those instead of the plan's. Nobody under 18 is asked, by their
   own set-up or a plan's (ADR 2360): the coach is told so in plain words, and one already waiting when
   somebody is marked as under 18 is excused.
5. **A week does not count** when the membership is paused, the client has no coach, or the coach is on leave at the hour it is
   asked or due, or the coach excuses it. No reason is kept for an excuse: why somebody was away is theirs.
6. **The coach is told once.** At the gym's number missed in a row there is one item for that client,
   on the list and on Today, with a message ready to send. It stays one item however many more are missed,
   and leaves Today when the coach writes. The notice, if the gym turns it on, goes once for each run.
7. **The coach's message is an alert and an email** in the coach's words, kept beside the update. One with a
   link, an address or a phone number is refused as it is written, since the host would hold it back.
8. **No score, no colour and no average** on how somebody feels, and nothing reads the words.
9. **It starts turned off.**
10. **An update goes to the coach the client has when they send it**, not the one who asked. The coach is on
    the answer, with when it was sent, and the host lets only them read it. When the coach changes, the
    pack's own work puts the new one on the update still open; until it has, the client's screen says "your
    coach". With no coach, there is nothing to send and sending is refused.
11. **Showing a new coach the earlier ones names that coach.** If the coach has changed since the client saw
    the question, nobody is shown anything.

## Considered

- **One object with the answers on it.** Automations could then read no part of it (ADR 2030), and
  something has to know that nobody answered.
- **Asking only the coach's own hours.** A client answers when they have a minute.
- **A chat message instead of a reply.** Chats with a coach are a piece of their own; a reply belongs
  beside the answer it is about.

## Consequences

- A gym's owner sees that updates are asked for, sent and missed, and never what they say.
- A parent does not read a child's answers in the family's account, and cannot send them for the child.
  Nobody under 18 is asked.
- A body number is kept with the update. Sending it to scans waits for scans to be built.
