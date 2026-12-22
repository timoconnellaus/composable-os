# ADR 1030: Live updates, screens and the live session

Status: accepted, 2026-12-01 (the owner's interview of that day, and his agreement to the spec the
same day; the spec is
[`docs/stages/83-live-session-tv-and-app.md`](../stages/83-live-session-tv-and-app.md), agreed).
Decides what ADR [0403](0403-http-surface-and-typed-client.md) left open (realtime). Amends, once
built, ADRs [0781](0781-a-device-as-a-caller-the-device-audience-and-device-roles.md) (what a
device reaches), [1001](1001-a-pack-role-that-makes-or-changes-records-itself.md) (a coach's reach)
and [0448](0448-programs-the-layout-assignments-and-the-log.md) (a session's plan), each with a
dated note. Reverses stage 41's decision that the gym TV stays the client's own, and makes a
temporary exception to stage 63 decision 2 (each client's own store account).

## Context

A coach runs a session on a phone or an iPad and changes a client's exercise. The client's phone
and the gym's TV must follow without anyone pulling to refresh. Nothing in the host is live today:
screens poll every few seconds to every minute, and ADR 0403 named exactly this case ("a coach and
a client seeing the same live workout") as a later primitive.

The first gym built this in its own code: one Durable Object per client that says "changed", each
app re-reading; and a TV, a web page in an Android TV shell, paired by a code, one object per
screen. The owner decided on 2026-12-01 that both become the platform's, that one app serves coaches
and members, and that a semi-private class is its class booking with each person on their own
program.

What the host has: one write path (`pipeline.ts`) whose `onCommitted` hook knows every changed
record after commit, in the client's scope; Durable Objects kept apart per client
(`keepObjectsApart`, `ClientDurableObject`, ADR 0615); and the enrolled device (ADRs 0780, 0781): a
credential that rotates, detects clones and lapses, held by a device that reads nothing as itself.

## Decision

1. **Live updates say "changed", never what.** One `LiveRoom` Durable Object per client holds
   hibernatable sockets, each tagged with topics. A message names topic numbers local to the
   socket. The app re-reads through the same operation, which checks everything again.
2. **A topic is a record kind's declared field and a value** (`programs.session person=P`). The
   object declares it (`live: [field]`); the host announces it after commit from `onCommitted`.
   No pack hooks a write (ADR 0404).
3. **A subscription is granted by a read.** A read that declares `live: true` returns a signed,
   10-minute ticket naming the topics it read. A ticket can name only what its holder was allowed
   to read; a socket's first message must be one. Tickets are signed with a key derived per client.
4. **When a socket is down, the app reconnects, re-reads and, on live screens, polls.**
5. **A live change is to one session.** `x.programs.sessionChange` writes one session's plan, with a
   guard on its last change (`record.update` gains `expect: { updatedAt }`). Removing an item with
   logged sets is refused. The program and later sessions are unchanged. Amends ADR 0448 (`plan`
   was written only by `assign`).
6. **A semi-private class is a class occurrence whose class type says each member follows their own
   program** (a field Programs adds to `bookings.classtype`; the product words it).
   `x.programs.classPeople` returns its booked people and each one's session for the day. **Any
   coach may read and change any client's sessions and logs** (the owner, 2026-12-01: "any coach
   can always see any client's sessions"), so a covering coach runs another coach's class with no
   grant of its own. Assigning a program stays limited to the people a coach looks after. Amends
   ADR 1001.
7. **A screen is an enrolled device of use `screen`,** paired by a 6-character code it shows and an
   admin types. What it shows is one row of state in core (a view and its arguments) set by staff
   with `screen.show`. **A screen reaches only the read of the view it shows, with exactly those
   arguments.** Amends ADR 0781 rule 4.
8. **Views are declared by packs** (`screenViews`). A general Screens pack owns slides, home,
   message, timer and idle; Programs and Bookings declare the gym's views. Neither core nor Screens
   carries gym words.
9. **Slides stay HTML and never run as code:** a sandboxed frame with no scripts and no same origin,
   a CSP, and a check at write.
10. **One app for coaches and members,** each signed in with their own session (ADR 0451); a person
    with both sees a switch. The TV is not the app: a web page on the desk origin in a TV shell the
    template provides.
11. **The first gym's TestFlight builds use the owner's Apple account for now,** as a separate test
    app, until the gym's own account publishes the real app. A temporary exception to stage 63
    decision 2, for testing only.

## Why

- **"Changed" and re-read** keeps the socket out of the visibility seam's way: nothing travels on it
  that a read would not have returned, and every rule is checked at the read. It also makes a
  dropped socket harmless: reconnect and re-read is the whole recovery.
- **A ticket from a read** answers "what may this caller listen to" with the question the host
  already answers, "what may this caller read". A separate subscription permission would be a
  second copy of the seam.
- **One room per client** costs nothing while nobody is connected and holds a gym's sockets easily;
  rooms per class or per screen would multiply objects for no gain.
- **A screen bound to what staff put on it** is narrower than any audience: a stolen TV credential
  shows what the TV showed.
- **Reusing the enrolled device** keeps one credential to harden, revoke and audit.
- **A session change, not a program change,** is what a coach means mid-session, and it keeps a
  published program a record of what was planned.

## Consequences

- The HTTP contract gains an optional `live` in a read's answer and two socket routes (`/api/v1/live`
  and the desk origin's `/live`). Additive.
- A release of cos-app restarts every `LiveRoom`; clients reconnect. If that proves heavy, the class
  moves to the rarely deployed cos-client-db Worker.
- Every live screen meets the day's-work standard D6 ("it updates when someone else changes it").
- Any coach can read and change any client's sessions, which covers a semi-private class of
  another coach's clients.
- Chat in the app is two kinds of conversation (the owner, 2026-12-01): the business's chat, which
  is stage 36's shared inbox, and a private chat between a client and their coach, opened by an
  admin only for a stated reason that both people see. Its details are a short spec of their own,
  agreed before the app's chat step.
- The first gym's TV moves all at once, when its coaching has moved; until then it stays on its
  current system.
- The first gym's own live room, TV objects and TV page are retired once moved.

## Considered

- **Data on the socket** (send the new session): faster by one request, but a second path past the
  seam for every kind of record, and stale on reconnect anyway. Refused.
- **A Durable Object per screen** (the first gym's design): it held the screen's state in the object.
  Here the state is a row in the client's database and the room is stateless, so one room serves
  screens and apps.
- **Subscribing by name** (`subscribe("person:P")`) with a permission check per topic: a second
  copy of every read's rules. Refused for decision 3.
- **The TV as a customer or staff session:** a person's credential on a wall. Refused.
- **Slides as structured fields only:** safer still, but the gym's slides and its assistant's slide
  design guide are HTML. A sandbox keeps them safe without rewriting them.
- **EAS for iOS builds:** a hosted build service with its own credentials store. The template's
  `prebuild` and `xcodebuild` path (stage 63) keeps signing in the repository's CI.

## Note, 2026-12-01: assigning to any client, and a chat is between people
- **Decision 6, assigning.** The owner later the same day: any coach may assign a program to any
  client ("yes"). "Assigning a program stays limited to the people a coach looks after" no longer
  holds; "My clients" stays the people a coach looks after, a convenience list and not a limit.
  See ADR 1001's note of this date and stage 83's decision 12.
- **Chat.** The Consequences' "a private chat between a client and their coach" is replaced. Asked
  which coach a client with two coaches chats with, the owner answered: "one chat each. I don't
  think we inherently 'have a chat with a coach'. It's chats with people - some of or one whom
  happens to be the coach". A chat is between people: a client has the business's chat and a
  private chat with each staff member they talk to. A new coach is a different person, so a
  different chat, and nothing closes. Its design is
  [ADR 1070](1070-a-chat-is-between-people.md) and [stage 85](../stages/85-chat-between-people.md),
  agreed the same day.

## Note, 2026-12-09: the TV moves first, and keeps its remote

The owner's interview of 2026-12-09 (stage 83, decisions 13 to 17):

- **Consequences, "the first gym's TV moves all at once, when its coaching has moved"** is
  replaced: it moves first, once its views are built (steps 4 to 6) and its programs are imported,
  still all at once. The first move carries slides, timer, the class program, classes, home,
  message and idle; the client and semi-private views come later.
- **Decision 7, "a screen reaches only the read of the view it shows, with exactly those
  arguments"** holds, but what it shows is no longer only staff's to set: the TV keeps its remote,
  so a screen may put on itself a view about no one person (`selfSelect`, `screen.select`).
  The spec's "the TV never chooses" holds for any view about one person. The exact rule is ADR
  0781's note of this date; as built, ADR 1032.
- **Decision 8:** the classes view reads the first gym's classes from a timetable file exported
  from its booking system and loaded by staff through the booking-system connection's file source
  (stage 65), reloaded when the timetable changes; not from Bookings. There will be no live
  connection to that system.


## Note, 2026-12-15: on Postgres, no room

Stage 74 moved live updates onto the Node host (ADR 1310 decision 16). **Decision 1's
`LiveRoom` Durable Object is gone:** the web process holds the sockets, and a write announces its
topics with a Postgres `NOTIFY` in its own transaction, heard on each process's one listening
connection. Decision 2's "the host announces it after commit from `onCommitted`" becomes "in the
write's transaction, before it commits": Postgres delivers the notice only if it does. The rest
holds as decided: "changed" and nothing else, topics as declared fields with an id for their
value, a ticket from a read, and reading again and polling when the socket is down. As built:
[ADR 1312](1312-live-updates-on-postgres-as-built.md).
