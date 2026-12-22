# Stage 83: The live session, the TV and the app

Read first: [`AGENTS.md`](../../AGENTS.md), ADR
[1030](../adr/1030-live-updates-screens-and-the-live-session.md) (the decisions this stage builds,
accepted), ADRs [0403](../adr/0403-http-surface-and-typed-client.md) (the typed client; realtime
left open), [0402](../adr/0402-staff-and-customers.md) (audiences),
[0401](../adr/0401-platform-packs-screens.md) and [0404](../adr/0404-behaviours-are-the-vocabulary.md) (rules live in
the host), [0780](../adr/0780-the-enrolled-device.md) and
[0781](../adr/0781-a-device-as-a-caller-the-device-audience-and-device-roles.md) (the enrolled
device), [0451](../adr/0451-role-clients-staff-in-the-mobile-app-and-browser-calls.md) (staff in
the mobile app), [0615](../adr/0615-every-entry-decides-the-client.md) (every entry decides the
client), [1001](../adr/1001-a-pack-role-that-makes-or-changes-records-itself.md) (the coach's
writes) and [0448](../adr/0448-programs-the-layout-assignments-and-the-log.md) (Programs); stages
[41](41-programs.md), [51](51-kiosk-check-in.md), [63](63-app-publishing.md),
[66](66-one-host-many-clients.md) and [36](36-inbox.md); issue #120; code: `packs/programs`
(`index.ts`, `tools.ts`, `layout.ts`, `blocks/programs-native-*`), `packs/bookings` (`index.ts`,
`tools.ts`, `blocks/bookings-native-class-list`), `packages/core/src/pipeline.ts` (`onCommitted`),
`packages/core/src/devices/`, `apps/app/src/server/http/desk.ts`, `apps/app/src/server/entry.ts`,
`packages/db/src/client-bindings.ts` (`keepObjectsApart`), `packages/db/src/client-objects.ts`
(`ClientDurableObject`), `packages/client/src`, `templates/client/apps/mobile` and
`templates/client/.github/workflows/app.yml`.

Status: **spec agreed (owner, 2026-12-01)**. He agreed the plan in that day's interview, then the
spec itself ("are the three specs agreed so building can start?": "Yes"), answering four of its
five questions; the fifth was decided by the coordinator. His answers widened a coach's reach to
every client's sessions, made chat two kinds of conversation and move the first gym's TV all at
once, when coaching has moved (step 14). Later the same day he let any coach assign a program to
any client (decision 12) and said a chat is between people (decision 10, as amended); chat's design
is [stage 85](85-chat-between-people.md), agreed the same day. On 2026-12-09 he moved the first
gym's TV ahead of coaching and let a screen keep its remote (decisions 13 to 17, "Amended
2026-12-09").

## Goal

A coach runs a session from a phone or an iPad. When the coach changes a client's exercise mid
session, the client's phone and the gym's TV show the change within a second or two. A semi-private
class (a few clients, each on their own program) shows on the TV one client at a time, on the
coach's iPad as programs to swipe between, and on each client's phone as their own program only.
The TV, its slides and its staff controls move from the first gym's own code into the platform,
paired as today. Coaches and members use one app on phone and tablet. The first gym's staff get it
on TestFlight.

## What exists today (from the code, `main` at 2026-12-01)

**Nothing is live.** Every screen that follows changes polls with TanStack Query: Today every 60
seconds (`apps/app/src/components/today-page.tsx`), the notification bell every 60, signing at the
desk every 2, automation runs every 5. The only WebSocket in the host is the assistant's
(`GET /api/assistant/socket`, `apps/app/src/server/assistant/http.ts`, a hibernatable socket on the
`AssistantAgent` object, same origin only). ADR 0403 left realtime open ("a coach and a client
seeing the same live workout ... is a later primitive"); stages 23, 36 and 50 each deferred it.

**Every write has one path, and it already reports what it changed.** `invoke()` and
`packages/core/src/pipeline.ts` run every operation. After the handler, each record change
(`RecordChange { object, id, action, before, after }`) becomes an automation event in the same
batch, and after commit the synchronous `onCommitted(CommitEvent { operation, changes })` hook runs,
inside the client's scope. cos-app uses it only for embeddings (`apps/app/src/server/ai.ts`).

**Durable Objects can be one per client already.** On the shared host each client's database is its
own `ClientDb` object (ADR 0611). Every app and runner namespace is wrapped by `keepObjectsApart`
(`packages/db/src/client-bindings.ts`): names become `<client>:<proof>:<name>`, other clients' ids
are refused, and each class extends `ClientDurableObject`, which reads its client from its own name
and re-checks admission on every call. A new namespace needs a wrapper in `BINDING_WRAPPERS` and a
new migration tag (ADR 0615, ADR 0352).

**Programs: a client's session is a copy, and nobody can change it.** `x.programs.assign` reads a
published program version and writes one `programs.session` per session in it, each with a copy of
that session's `plan` (a document field checked against `SESSION_PLAN_SCHEMA`) and a `date`
(`packs/programs/tools.ts`). "Editing the program later changes none of them." `plan` is
`readOnly`, so no operation changes one session's exercises; a coach's only way is to edit the
program, publish it and assign again. There is no version guard on `record.update` (ADR 0448 calls
it platform work). Members read their own sessions (`x.programs.today`, `sessionGet`) and log sets
(`logAdd`, `logUpdate`, `logRemove`, `sessionComplete`, staff and customer audiences, permission
`programs:coach` for staff). The coach role (`programs.coach`) looks after the people an active
assignment names them coach of, writes client programs (`change: { any: true }`, ADR 1001 as
amended 2026-12-01) and adds exercises.

**Bookings: a class occurrence knows its coach and its people.** `bookings.class` (one occurrence:
`startsAt`, `classType`, `room`, `coach`) and `bookings.booking` (`class`, `person`, `state`:
booked, attended, waiting and others). `bookings.coach.user` is the staff account. The coach reads a
day with `x.bookings.day` and a class with `x.bookings.roster`, and marks attendance. Bookings never
references Programs; Programs requires Bookings and points `assignment.classType` and
`session.classType` at `bookings.classtype`. `bookings.classtype` has no kind beyond `staffOnly`.
`x.programs.classToday` takes a class type and a date, not an occurrence.

**A semi-private session is not a record.** "Semi-private" appears only in stage 41's decisions ("an
ordinary program for one client, which they track"). Nothing joins a class occurrence to its
people's sessions.

**A paired device exists, for the desk.** Stage 51 built the enrolled device (`core_device`, ADR
0780) and the `device` audience (ADR 0781): an admin calls `device.enrol` and gets a 10-character
code; the device types it at the desk origin's `/enrol`; `device.claim` sets an HttpOnly
`__Host-` cookie that rotates every 24 hours, detects clones and lapses after 30 days unused. A
device is a caller that reads nothing through the visibility seam; it reaches only `device.heartbeat`
and tools of its role's own pack open to `device` alone. On the shared host each client has a desk
hostname (`<id>-desk.<domain>`, stage 66 step 8). Stage 51 step 6 (the tablet's screen on the
desk) is not built, so no device-role page is served yet.

**The app.** The template's app (`templates/client/apps/mobile`) is Expo 58 and React Native 0.88.1,
`orientation: "portrait"`, `supportsTablet: false`, no `eas.json`, only `start` and `typecheck`
scripts. It holds a customer session and a separate staff session (ADR 0451, `src/host.ts`) but
wires only the customer's Home and Account. Coach blocks exist and are wired nowhere:
`programs-native-coach-client` (one client, logging for them), `programs-native-session` (the
logger, with `personId` for a coach), `programs-native-history`, `bookings-native-class-list` (the
coach's classes and roster). There is no list of a coach's clients, no chat block (stage 36 step 4,
chat, not built), no tablet layout and no `useWindowDimensions` anywhere. A person who is both staff
and a member has two accounts that nothing links (`CONTEXT.md`, three hats).

**Publishing.** Stage 63 steps 1 to 3 are built: `mobile.app` in `product.ts`, `cos app check`,
`cos app record`, and the template's CI workflow (`app.yml`): Android by `expo prebuild` and
`./gradlew bundleRelease`, iOS by `expo prebuild`, `xcodebuild archive` with automatic signing and
an App Store Connect API key, then `-exportArchive` straight to TestFlight, on a macOS runner behind
the `app-upload` environment. Never run on a real store account. Stage 63 decision 2: each client's
app is published from the client's own store accounts.

**The TV.** No signage, display or TV in any pack or in core. Stage 41 decided that the gym TV stays
the first gym's own and reads programs from the platform. Stage 24 and stage 63 left "a TV app" out
(issue #120).

**The first gym's repository** (facts found 2026-12-01, to be confirmed there by whoever builds):
its `mobile/` app (Expo ~58, React Native 0.88.1) has two builds. Its own-backend build has member
and coach screens. Its platform build (`EXPO_PUBLIC_PLATFORM=1`, a draft PR) has member screens
only; coach screens and chat are off in `mobile/src/features.ts`. No `eas.json`, no Apple team, no
iOS build ever made, portrait only, and its `product.ts` has no `mobile.app`. Its TV is
`android-tv/`, a Kotlin WebView shell on a Google TV loading `/tv`, paired by a 6-character code,
one Durable Object per screen with a hibernatable socket (`src/tv/server/screen-do.ts`), reducers
in `src/tv/state.ts`, states home, timer, classes, program, message, slides and idle; slides are raw
HTML rows (`tv_slides`); staff tools show a program, step blocks, run a timer, show a message and
slides. Its live updates are one room object per client that says "changed" (`src/app/live.ts`,
`room-do.ts`).

## Decided by the owner (2026-12-01)

1. **One app for coaches and members,** each seeing their own things, on phone and tablet. The TV
   stays a web page in a thin TV shell.
2. **The platform build.** What it lacks is added in this order: coach screens, then chat, then
   control of the TV.
3. **Order of trying it:** the live session and the TV first, on the owner's Android phone and the
   TV over ADB; then tablet layouts; then TestFlight for the gym's staff (an iPad and iPhones).
4. **Apple account:** the owner's for TestFlight now, the gym's later. A temporary exception to
   stage 63 decision 2.
5. **The TV moves into the platform** as designed today (paired by a code), then gains the client
   view and the semi-private view. This reverses stage 41's decision that the gym TV stays the first gym's own.
6. **Live updates are a platform feature:** the room says "changed" and everyone re-reads. A coach
   changes a program mid session; the client's phone and the TV follow.
7. **A semi-private session is the class booking:** everyone booked into that class occurrence, each
   with their own program for the day. The TV shows one client's program at a time, changing every
   15 seconds. The coach's iPad or phone shows all of them, swiped between. A client's phone shows
   only their own.

His answers when he agreed the spec (2026-12-01), to its questions:

8. **Any coach can always see any client's sessions.** Asked whether a class's coach may read and
   change the sessions of everyone booked in, he answered: "Yes, and any coach can always see any
   client's sessions." So, in the gym product, the coach role may read and change any client's
   sessions and logs, not only those of the people they look after, and not only on a class's day.
   It matches his ruling that any coach may change any client program (ADR 1001 as amended
   2026-12-01, `change: { any: true }`).
9. **Names on the TV:** first name and last initial, as a setting per gym.
10. **Chat: a chat is between people.** His words: "I think chat should be private when it's
    between two people. The coach is the person's coach at the time - if they switch coaches
    that's a new chat", and "I think there would be a generic [business-named] chat too - where any
    coach / admin could see". On an admin reading a private chat: "Not routinely. An admin can open
    one chat for a stated reason; it is recorded, and both people can see that it was opened."
    *Amended 2026-12-01:* asked which coach a client with two coaches chats with, he answered:
    "one chat each. I don't think we inherently 'have a chat with a coach'. It's chats with people
    - some of or one whom happens to be the coach". So a client has, in the app:
    - **the business's chat,** named after the business: stage 36's shared inbox chat. Any coach or
      admin who works it reads and answers it, and each reply shows who wrote it;
    - **private chats with people,** each between the client and one staff member, by that person's
      name, read by the two of them only. That the staff member is the client's coach is a fact
      about the two people, not a kind of chat. A new coach is simply a different person, so a
      different chat; nothing needs to close. (The coordinator's earlier assumption here, that an
      old coach chat closes to new messages, is void.)

    The design is [stage 85](85-chat-between-people.md) and
    [ADR 1070](../adr/1070-a-chat-is-between-people.md), agreed the same day.
11. **When the first gym's TV moves:** "All at once, when coaching has moved." Not in two parts.
    Until then the TV is built and tried on staging and on the owner's own TV over ADB; the gym's
    live TV stays on its current system.
12. **Any coach may assign a program to any client** (2026-12-01). Asked "should any coach be able
    to assign a program to any client, not only those they look after?", he answered "yes". So, in
    the gym product, the coach role may assign a client program to any client. "My clients" stays
    the list of the people a coach looks after: a convenience list, not a limit. Nothing he was not
    asked about is widened (ADR 1001's note of this date).

### Amended 2026-12-09 (the owner's interview of that day)

The first gym's TV is the only part of its current system it still uses every day, so the owner
moved it to the front. Decisions 1 to 12 stay as written; where one of these changes them, it says
which.

13. **The TV moves first, ahead of coaching.** Replaces decision 11 ("all at once, when coaching
    has moved"). The first gym's TV moves as soon as its views are built (steps 4 to 6), still all
    at once (never half on each system), without waiting for steps 2, 3 and 7. Step 14 no longer
    needs step 8, step 11 or the gym's coaches on the platform build.
14. **What the first move carries:** slides, timer, the class program (today's workout,
    `programs.class`) and classes, plus home, message and idle. The client view
    (`programs.client`) and the semi-private carousel (`programs.semiPrivate`) come later, as
    planned, with step 3 (now step 15).
15. **The TV keeps its remote.** Coaches pick the program, page through it and run the timer from
    the TV's remote today, and keep doing so. Amends the design's "the TV never names a class or a
    person itself" and ADR 1030 decision 7: a paired screen may switch itself between views about no
    one person (the timer, the slides, home, message, idle, class programs and classes), through
    `screen.select`. Views about one person (`programs.client`, `programs.semiPrivate`) stay
    staff's to put on a screen (`screen.show`). The rule (ADR 0781's note of this date, ADR 1032):
    a view declares `selfSelect: true` only if its read names no person, and the contract check
    refuses `selfSelect` on a view whose arguments or read reach one person; whichever way a view
    was chosen, the screen's read tool is called only with the arguments of what it is showing.
16. **Programs are imported first.** The first gym's programs are loaded into the Programs pack
    as data over MCP (stage 41's `x.programs.programSave`, `skills/import-programs`; amended
    2026-12-09: `cos programs import` was removed, ADR 0448) before the move; from moving day
    coaches write programs on the platform. A prerequisite of step 14, not a build step.
17. **Classes come from the old booking system as a timetable file,** never a live connection
    (the owner, 2026-12-09: there will be no live connection to that system). Staff export the
    timetable from it and load it through the booking-system connection's file source (stage 65,
    `packages/gatekeeper-booking-system`, core's copy of the timetable), and load it again when
    the timetable changes. The classes view reads that copy, not Bookings. This changes step 5's
    `bookings.classes` view (recorded there).

## The design in one page

```
 coach's phone / iPad         client's phone              TV (WebView shell)
   x.programs.sessionChange     x.programs.today           desk origin /screen
           │                         │ live ticket               │ device cookie
           ▼                         ▼                           ▼
   ┌──────────── pipeline (one write path) ────────────┐   screen.current, view reads
   │ commit → onCommitted → topics from the objects'   │
   │ declared live fields: programs.session person=P   │
   └──────────────────────┬────────────────────────────┘
                          ▼
            LiveRoom (one Durable Object per client, hibernating sockets,
            each socket tagged with the topics its ticket names)
                          │  "changed: 3"   (no data on the socket)
                          ▼
            every subscriber of topic 3 re-reads through its own operation
```

- **Live updates** (platform). A read that may go stale returns, beside its answer, a short-lived
  signed **live ticket** naming the topics it read. The app opens one socket per client host and
  sends the ticket; the client's `LiveRoom` object tags the socket with those topics. A commit
  announces the topics of what it changed, declared by record kind on the object (`live: ["person"]`),
  never by a pack hooking writes. The room sends "changed" with a topic number and nothing else; the
  app re-reads through the same operation, which checks everything again.
- **The live session** (Programs). A new tool, `x.programs.sessionChange`, lets a coach change one
  client's session (its plan) with a guard on the session's last change. The client's phone, the
  coach's other devices and a TV showing that client re-read.
- **The semi-private class** (Programs, over Bookings). A class type says, through a field Programs
  adds to it, that its members each follow their own program. `x.programs.classPeople` returns one
  class occurrence's people and each one's session for that day. Any coach may read and change
  those sessions, as any client's (decision 8).
- **Screens** (core, plus a general Screens pack, plus views from Programs and Bookings). A TV is an
  enrolled device of a new use, `screen`, paired by a code it shows. What it shows is one row of
  state in the host (a view and its arguments) that staff set; the TV reads only that view, with
  exactly those arguments. Slides are HTML shown in a sandbox with no scripts.
- **The app.** The platform's native coach blocks and the template's wiring make one app with a
  member side and a staff side. Tablets get two panes on the coach's screens. Built and tried in
  the owner's order, in the first gym's repository.

## Out of scope

- **Push notifications** (stage 63 step 9, stage 30). Live updates reach an open app only.
- **Changing a program's later sessions from a live change.** A change applies to that one session.
  Changing the program and assigning again stays as today.
- **A member changing their own plan.** Members log sets; only staff change a plan.
- **A semi-private record.** The group is the booking (decision 7); nothing new is stored for it.
- **Presence** (who else is looking), typing indicators, and data on the socket.
- **A TV app for tvOS or Fire TV.** The shell is for Android TV and Google TV.
- **Over-the-air updates** of the app (stage 63 decision 5).
- **Chat's design.** The owner decided its shape (decision 10); its details are
  [stage 85](85-chat-between-people.md), agreed before step 10.
- **Releasing the app to the public stores.** TestFlight and the owner's devices only.

## Acceptance criteria

1. **Step 1, live updates.**
   - An object may declare `live: [<field>, …]` (a relation or user field). A runtime extension's
     declaration is refused by `cos ext check` and install, as device roles are.
   - A read operation may declare `live: true`; its handler names topics with
     `ctx.live.watch(object, field, value)`, refused unless the object declares that field. The
     answer's envelope gains `live: { ticket, expiresAt }`: HMAC-signed with a key derived per
     client (as the desk secret is, ADR 0616), naming the client, the caller (kind and id), the
     topics and an expiry 10 minutes away. Additive in the contract (ADR 0417).
   - `LiveRoom`, one object per client (`live` inside the client's namer, `ClientDurableObject`,
     a `keepObjectsApart` wrapper in `BINDING_WRAPPERS`, its own migration tag), accepts
     hibernatable sockets at `GET /api/v1/live` (staff and native callers, any origin the HTTP
     surface allows) and `GET /live` on the desk origin (screens). The first message must be a
     valid ticket for that client within 5 seconds or the socket closes; a later ticket adds
     topics (a re-read renews them). Ping and pong are answered without waking the object
     (`setWebSocketAutoResponse`).
   - After every commit, in cos-app and cos-runner, `onCommitted` sends the room the topics of the
     changed records' declared fields, before and after values both (a session moved from one
     person to another tells both). One message per commit, at most, sent after the answer
     (`waitUntil`), never failing the write. Restricted changes and test-mode calls announce
     nothing, as for automation events.
   - The room sends `{"changed":[n,…]}` (numbers local to that socket) to every socket holding a
     changed topic, coalesced over 250 ms. Nothing else ever goes down the socket.
   - A ticket expired or revoked (the session signed out, the device revoked) closes the socket at
     the next message; the app re-reads, which either renews or refuses.
   - `@composable-os/client` gains `live`: one socket per host, reconnect with jittered backoff,
     re-read every watched query on reconnect, and polling (every 15 seconds on a screen marked
     live, else none) while no socket is open for 30 seconds. A React Query helper
     (`useLiveQuery`) for web and native, shared logic in the client package.
   - Tests: two-client suite (a ticket of client A refused by client B's room; a topic of A never
     reaches B), a member never receives a topic of another member, a commit announces exactly its
     declared topics, the socket carries no record data (a test reads every frame), reconnect
     re-reads, a revoked device's socket closes.
2. **Step 2, changing a client's session.**
   - `record.update` gains an optional guard, `expect: { updatedAt }`; a changed record answers
     `conflict` with who changed it and when (the platform work ADR 0448 named).
   - `x.programs.sessionChange { sessionId, plan, expect }` (staff, permission `programs:coach`,
     risk write): writes the session's `plan`, checked against `SESSION_PLAN_SCHEMA`. Allowed for any
     coach and anyone holding `programs:assign` (decision 8). It refuses removing or replacing an item that
     has logged sets ("logged already: mark it skipped"); targets, order, notes, new items and
     new sets are free. The session keeps a `changedBy` and `changedAt`.
   - **Any coach reaches any client's sessions** (decision 8): the coach role (`programs.coach`)
     reads `programs.session` and `programs.log` whole, not only for the people it looks after
     (ADR 0889's limit no longer applies to these two objects), and may call `sessionChange` and
     log sets for any client. Class and course programs and the bank stay as ADR 1001 has them;
     ADR 1001 carries a dated note. "My clients" (step 7) is still the people a coach looks after,
     a convenience list and not a limit; any other client is found by search.
   - **Any coach assigns to any client** (decision 12): `x.programs.assign` with a `personId` is
     allowed to the coach role for any client. The role's looks-after limit no longer holds on what
     `assign` writes and reads in that call: the new assignment, its sessions, the part-made
     assignment it finishes, and the client's name (`person.get` inside the tool run).
   - **A coach reads the assignments they made:** the role reads (`record.get`, `record.list`) a
     `programs.assignment` whose `assignedBy` is its holder, as well as those about the people it
     looks after. Other assignments stay out of its sight.
   - **Assigning does not make a coach look after the client:** who a client's coach is
     (`assignment.coach`) stays a person's choice (`personApproves`), and `assign` never sets it.
   - `programs.session` and `programs.log` declare `live: ["person"]`; `today`, `sessionGet`,
     `history` and `classToday` declare `live: true`.
   - The native session block (`programs-native-session`) shows a coach's change on the client's
     phone without losing sets not yet saved (its queue is keyed by set, as now); a set queued for
     an item the coach removed is kept and shown under "also done".
   - Tests: two coaches saving the same session, the second refused and shown the first's change;
     coach changes while the client logs, both kept; a coach who does not look after the person
     reads and changes their session; a member, and a staff account without `programs:coach` or
     `programs:assign`, refused; a coach assigns a client program to a client they do not look
     after, then reads and lists that assignment, and the client does not join their "My clients";
     another coach's assignment for a client neither looks after is not found; a coach still cannot
     assign a class program.
3. **Step 3, the semi-private class.**
   - Programs adds a field to `bookings.classtype`: `programs.plans` with `class` (one class
     program, levels; the default, as today) or `personal` (each member follows their own). The
     gym product names `personal` "Semi-private".
   - `x.programs.classPeople { classId }` (staff, `programs:coach`, read, `live: true`) answers the
     class (time, type, room, coach) and, for each person booked or attended (not waiting, left or
     cancelled), their name and their session for the class's local date: the session dated that
     day; else the earliest planned session of their active personal assignment dated before it
     (catching up); else none, answered as `session: null`. Callers: any coach, anyone with
     `bookings:desk` or `programs:assign`.
   - No special grant: any coach already reads and changes every client's sessions (step 2,
     decision 8), so a covering coach runs another coach's class with nothing more.
   - Topics: the class (`bookings.booking` declares `live: ["class"]`) and each person.
   - Tests: a class with three people, one with no session that day; a person who cancels drops out
     at once; a coach who does not coach the class reads it; a member refused.
4. **Step 4, screens in core.**
   - `core_device` gains the use `screen` and `showing` (a view key, its arguments as JSON, who set
     it and when). Migration 1630.
   - Pairing: the TV page at the desk origin's `/screen` with no credential asks the host for a
     pairing (`screen.pairStart`, public, limited per address) and shows a 6-character code (no
     0, O, 1, I) valid 10 minutes. An admin types it in Settings → Screens (or the staff app) with
     a name (`screen.pair`, `users:manage`, humans only, the wrong-code lock-out of ADR 0780); the
     TV's next poll gets the device cookie. Everything after pairing is ADR 0780's: rotation,
     clones, lapsing, revoking, every admin told.
   - A pack declares `screenViews`: `{ key, label, args (zod), block (a web block of the pack),
     read (a tool of the pack open to device only) }`. The contract check holds each read tool to
     ADR 0781's rules (read only, device only, no person's approval) and refuses a view whose
     block or tool is another pack's.
   - `screen.show { deviceId, view, args }` (staff, core permission `screens:control`, admins and
     by grant; coaches granted it in the gym product) checks the view is installed and its args
     parse, writes `showing` and announces the screen's topic. `screen.current` (device) answers
     the screen's showing and its settings with a live ticket.
   - The device check (ADR 0781 rule 4, amended): a screen reaches `device.heartbeat`,
     `screen.current` and a view's read tool only when that view is the one it shows, called with
     exactly the arguments staff set. The TV never names a class or a person itself.
   - *Amended 2026-12-09 (decision 15):* a view may declare `selfSelect: true`, and the contract
     check refuses it on a view whose arguments or read reach one person. A screen's own
     `screen.select { view, args }` (device, its own screen only) shows a `selfSelect` view: its
     arguments are parsed and it is announced as `screen.show` is. The device check is otherwise
     unchanged: the read tool is called only with the arguments of what the screen shows, whoever
     chose it. Tests add: a screen selecting a `selfSelect` view succeeds; a screen selecting a
     person view is refused; a screen selecting for another screen is refused; the contract check
     refuses `selfSelect` on a person view.
   - The desk origin serves `/screen` (the TV page) beside `/enrol`; on the shared host it is the
     client's desk hostname.
   - Tests: a screen showing class A asking for class B refused; a screen asking for a view it is
     not showing refused; pairing code guessing limited; a revoked screen gets nothing; two-client.
5. **Step 5, the Screens pack and the views.**
   - A general pack, `screens` (no gym wording; ADR 0980): `screens.slide` (title, `html`, enabled,
     order, starts and ends dates), Settings → Screens (each screen's name, its home view, idle
     hours, the carousel interval, default 15 seconds, and how names show: first name and last
     initial, a setting per gym, decision 9), the TV page block (`screens-tv`, a web skin a client restyles with
     `cos add`), and views: home, message, timer (start, pause, stop; the TV counts locally from
     the state), slides (rotating), idle.
   - **Slides stay HTML, shown safely:** each slide renders in an `<iframe sandbox srcdoc>` with no
     `allow-scripts` and no `allow-same-origin`, under a CSP allowing images only from the host's
     media and fonts from Google Fonts; `screens.slide` refuses `<script>`, event attributes,
     `javascript:` links and outside images at write, with the reason. A slide's HTML never runs in
     the desk origin's page.
   - Programs' views: `programs.class` (a class type's session for a day and which block is up;
     next and previous block are `screen.show` with the block moved), `programs.client` (one
     person's session for a day), `programs.semiPrivate` (a class occurrence: the carousel, one
     person at a time at the settings' interval, people with no session that day left out, an
     empty class showing the class's name). Bookings' view: `bookings.classes` (today's classes,
     times, coach's first name, places left).
   - *Amended 2026-12-09 (decisions 13 to 15, 17):* step 5 builds the views of the first move
     (home, message, timer, slides, idle, `programs.class` and the classes view), each but the
     person views `selfSelect`, and the TV page answers the remote: choosing a view, paging through
     a class program's blocks and running the timer (each a `screen.select`). The classes view
     reads the booking-system connection's timetable (stage 65's copy, from a timetable file
     staff load and reload, decision 17), not Bookings; which pack declares it is settled here. `programs.client` and `programs.semiPrivate` move to step 15.
   - *Amended 2026-12-09 (step 5's build):* the pack's id is `signage` (its slide `signage.slide`,
     its TV page block `signage-tv`), since `screens` is a core permission namespace (ADR 1032);
     Bookings declares the classes view, reading the timetable through core's `outside.classes`.
   - Staff control: a web block in the staff admin (the Screens place) and operations reachable by
     MCP: which screen shows what, and a button for each view. Every operation the old staff tools
     had has one here (show program, next and previous block, timer, message, slides, home).
   - `packs/screens/docs/overview.md` and the blocks' previews (`apps/screens/previews/`).
   - Tests: the slide checks; the carousel skipping a person without a session; a screen following
     a coach's `sessionChange` within one announcement; the e2e journey "pair a screen, show a
     class, change a client's session, the screen follows".
6. **Step 6, the TV shell in the template.**
   - `templates/client/apps/tv-android`: a Kotlin WebView shell for Android TV and Google TV
     (leanback launcher banner, landscape, keep the screen on, full screen, reload on network
     return, a cached last frame instead of a blank page) that loads the client's desk origin's
     `/screen`. Its URL and app id from `product.ts` (`tv: { ids: { android }, environments }`),
     checked by `cos app check`. `cos create --with-tv` copies it.
   - Scripts: `pnpm tv:build` (`./gradlew assembleDebug` and `assembleRelease` with a local
     keystore) and `pnpm tv:install` (`adb install -r`), with the runbook: `adb connect <tv>:5555`
     after turning on network debugging on the TV.
   - *Amended 2026-12-09 (decision 15):* the shell passes the remote's keys (the arrows, select,
     back, play and pause) to the page.
7. **Step 7, the coach's screens in the app.**
   - Native blocks: `programs-native-my-clients` (the people the coach looks after, today's session
     for each, and search over every client, since any coach works with any client: decisions 8
     and 12), the client page (`programs-native-coach-client`, gaining sessions ahead),
     `programs-native-live-session` (the session logger for a coach with changing the plan in
     place, live), `programs-native-class-session` (a semi-private class: the people across the top,
     swipe between programs, each live; from the coach's class list). Each names its screen kind
     (day's-work screens: D6 is met by step 1; the client page is a record page) and is built from
     `native-base` parts.
   - The template's app gains the staff side: when a staff session is held, the coach's tabs
     (Today's classes, Clients); when a customer session is held, the member's; when both, a
     switch at the top of the Account tab. Staff calls use role clients (ADR 0451), as now.
   - `package.json` scripts: `android` (`expo run:android --variant debug` to a connected device)
     and `android:release` (prebuild, `./gradlew assembleRelease`, `adb install`), for the owner's
     phone over ADB. `COS_ENV` and `COS_HOST_URL` pick the host, as now.
8. **Step 8, in the first gym's repository: on the owner's phone and the TV.** (A build session
   there opens PRs and never merges.) The platform build copies the step 7 blocks (`cos add`),
   switches on coach screens in `mobile/src/features.ts`, gains `tv` in `product.ts` and the
   template's TV shell; the owner runs it on his phone and on his own TV over ADB, against staging.
   The gym's live TV is not touched: it stays on its current system until step 14 (decision 11).
9. **Step 9, tablet layouts.** `supportsTablet: true`; `orientation: "default"` with phones held to
   portrait at start (`expo-screen-orientation`, shortest side under 600 points); a shared
   `native-base` part, `SplitView` (a list beside its detail at 600 points and wider, one at a time
   below), used by: my clients beside the client, the semi-private class (people beside the
   program), the coach's classes beside the roster. Member screens stay one column, centred, at a
   readable width. Pictures redrawn at a tablet size.
10. **Step 10, chat in the app.** The blocks of [stage 85](85-chat-between-people.md) (its step 5)
    wired into both sides of the app: the customer's Chats (the business's chat first, by its
    name, each reply showing who wrote it; then private chats with people, each by that person's
    name) and the staff member's Chats (their private chats, and the business's chat if they answer
    it), with "Message" on a client's page. A member nobody looks after sees the business's chat
    and any private chat a staff member started with them. In the first gym's repository, chat
    switched on in the platform build.
11. **Step 11, control of the TV in the app.** A native block, `screens-native-control`: the
    screens, what each shows, and the same buttons as the web; from the semi-private class, "Show on
    the TV". In the first gym's repository, wired in. *Amended 2026-12-09:* no longer needed
    before the TV moves (decision 15: the TV keeps its remote).
12. **Step 12, TestFlight for the gym's staff.** In the first gym's repository: `mobile.app` in
    `product.ts` with an iOS id for the test app (the real id plus `.beta`; decided by this spec), the template's `app.yml` copied, the
    owner's App Store Connect API key, distribution certificate and team id as secrets of its
    `app-upload` environment, one build to TestFlight, the gym's iPad and iPhones as testers.
    Platform: the runbook (`docs/app-publishing.md`) gains "a test app under another account" and
    "moving it to the client's account".
13. **Step 13, docs and the notes.** ADRs 1030 and 1001 noted with what was built; `CONTEXT.md` (Live ticket, Topic, Screen,
    Screen view), `docs/architecture.md`, the Programs, Bookings and Screens overviews, the guides
    and the generated docs true; `SITE.md` checked (it lists packs).
14. **Step 14, the first gym's TV moves, all at once** (decision 11). In the first gym's
    repository, once its coaching has moved (its programs imported and its coaches using the
    platform build): every view at once, as in "Moving the first gym's TV". Never before, and never
    in two parts.
    *Amended 2026-12-09 (decisions 13, 14 and 16):* the TV moves first, once steps 4 to 6 are built
    and its programs are imported, not once coaching has moved: every view of the first move at
    once (slides, timer, the class program, classes, home, message, idle), never in two parts.
15. **Step 15, the client view and the semi-private carousel** (decision 14). `programs.client`
    and `programs.semiPrivate` as step 5 first described them (staff-only views, never
    `selfSelect`), with their tests (the carousel skipping a person without a session).

## Dependencies

- Stage 51 steps 1 and 2 (built): the enrolled device and the device audience. Stage 51 step 6 (the
  tablet's screen on the desk) serves a device's page; whichever of it and step 4 here is built
  first builds the desk origin's route for a device's page, the other uses it.
- Stage 36 step 4 (chat for customers) and stage 85 step 5 (chat's blocks) for step 10.
- Stage 63 steps 1 to 3 (built) for step 12; steps 4 to 9 are not needed for TestFlight.
- Stage 66 (built to step 8): the desk hostname per client, `keepObjectsApart`.
- The first gym's coaching on the platform (its programs imported with stage 41's import, its
  coaches on the platform build) before its TV moves (step 14).
- Stage 81 (agreed) names the gym product's words; until it is built, "Semi-private" is the gym
  preset's word (stage 79).

## Migrations and numbers

Block CL (`docs/parallel-work.md`): migrations 1630 to 1649, ADRs 1030 to 1039. ADR 1030 is this
spec's. Migration 1630: `core_device`'s `screen` use and `showing`, and the pairing rows. Packs'
new fields and the slide object come from the reconciler. `LiveRoom` is a new Durable Object class
under a new migration tag in cos-app's `wrangler.jsonc`, not a database migration.

## Suggested build order

The owner's order: the live session and the TV first, tried over ADB; then tablets; then
TestFlight. Coach screens, then chat, then TV control in the app. Until step 11, staff control the
TV from the staff admin on the web and through MCP.

| # | Step | Where |
| --- | --- | --- |
| 1 | Live updates | core, client package, cos-app, cos-runner |
| 2 | Changing a client's session | core (`record.update`'s guard), Programs |
| 3 | The semi-private class | Programs |
| 4 | Screens in core | core, desk origin |
| 5 | The Screens pack and the views | Screens, Programs, Bookings |
| 6 | The TV shell in the template | template, `cos` |
| 7 | The coach's screens in the app | Programs blocks, template |
| 8 | On the owner's phone and the TV | the first gym's repository |
| 9 | Tablet layouts | native-base, blocks, template |
| 10 | Chat in the app | blocks, template, the first gym's repository |
| 11 | Control of the TV in the app | Screens blocks, the first gym's repository |
| 12 | TestFlight for the gym's staff | the first gym's repository, runbook |
| 13 | Docs and the notes | docs |
| 14 | The first gym's TV moves, all at once | the first gym's repository |
| 15 | The client view and the semi-private carousel | Programs |

Step 1 first; step 6 can run beside anything once step 4 has fixed the desk origin's `/screen`.
*Amended 2026-12-09:* the TV goes first: steps 4, 5 and 6, then step 14 (decision 13); step 15
follows step 3.
Steps 2, 3 and 4 can run beside each other after step 1 (2 and 3 touch Programs: one session after
the other). Step 10 waits for stage 85's blocks (its step 5).

## The answers in detail

### Live updates: rooms, topics and who may listen

**A room is one Durable Object per client;** a topic is what a socket listens to inside it. The
first gym's design (one room per client) is right for cost: one object per client, idle when
nobody is connected. One object per class occurrence or per screen would multiply objects for no
gain, since sockets in one object are tagged by topic (`acceptWebSocket(ws, tags)`,
`getWebSockets(tag)`). A gym has tens of sockets at once; one object holds far more.

**A topic is a record kind's declared field and a value:** `programs.session person=P`,
`bookings.booking class=C`, `screen D`. The object declares which fields are topics (ADR 0404's
rule: the host does it, the pack declares it). Announcing is the host's: `onCommitted` already
knows every changed record, in the client's scope, after commit.

**Who may listen is decided by a read they were allowed to make.** A topic is granted only in the
answer of a read that names it, and the answer came through the visibility seam (a member's own
rows), the role's reach (a coach's clients and classes) or the screen's showing. So a ticket never
names anything its holder could not read, and the socket says only "something you read changed",
never what. A coach who stops looking after someone keeps at most 10 minutes of "changed" for them,
with no data, and their next re-read is refused. Tickets are signed with a key derived per client,
so a ticket of one client is useless at another's room.

**The ticket goes in the first message, not the URL,** so it is not in request logs. Native sockets
need no headers (React Native's WebSocket would allow them, browsers do not), so one way serves
web, native and the TV.

**Cost on the shared host:** a hibernated socket costs no duration; only messages wake the room.
Pings are answered by the runtime without waking it. A client with nobody connected has an object
that never runs. The `LiveRoom` class lives in cos-app, so a release restarts it and every socket
drops: the client reconnects with backoff and re-reads, and the TV keeps showing what it had.

**When the socket drops,** the client package reconnects (1, 2, 4 … 30 seconds, jittered) and
re-reads everything it watches when it is back. A screen marked live (the session, the class, the
TV) polls every 15 seconds while it has been without a socket for 30 seconds, and the TV re-reads
every 5 minutes regardless, as a safety net.

### Editing a program mid-session

- **What a coach changes is the session, not the program.** "The client's session for today" is the
  `programs.session` dated today, a copy made by `assign` from a published program version. The
  program is the template it came from. Changing today's squat to a goblet squat changes that one
  session's `plan` (`x.programs.sessionChange`); the program and the client's later sessions stay.
  Changing the program for the weeks ahead stays as it is today (edit, publish, assign again).
- **Why a new tool and not `record.update`:** `plan` is `readOnly` on purpose (its sets are logged
  against it); one tool can hold the rules (no removing what is logged, the schema, who may) that a
  generic update cannot. The step confirms how `readOnly` is enforced and lets only this tool
  write it, as a state is written only by its moves.
- **What re-reads:** the session's topic is its person. The client's phone (watching `today` and
  `sessionGet`), the coach's other devices, the coach's class view (watching each person) and any
  TV showing that client or that class re-read.
- **Two people at once:** two coaches changing one plan: the second save is refused (`expect`),
  shown the first's change, and can apply theirs again. A coach changing the plan while the client
  logs sets: they touch different records (plan versus logs), so both stand; removing a logged item
  is refused. The client's unsaved sets stay queued on the phone, keyed by set.

### The semi-private class

- **What makes a class semi-private** is its class type, through a field Programs adds to
  `bookings.classtype` (Bookings stays general and never names Programs). The value is
  `personal`; the gym product's word for it is "Semi-private", so no client words it.
- **The people** are the class occurrence's bookings that are booked or attended. Waiting, left and
  cancelled are not in the room.
- **Each person's session for the day:** the session dated that day; if none, the earliest planned
  session dated before it (a client catching up); if none, nothing. The coach's view shows the
  person with "No session today" and a way to their page; the TV's carousel leaves them out.
- **Who may call it:** any coach, desk staff and anyone who assigns programs, and a screen showing
  that class. Since any coach reads and changes any client's sessions (decision 8), a covering
  coach runs the class with no grant of its own.

### The TV in the platform

- **Who owns screens: core and a general pack.** The screen itself is an enrolled device (core,
  ADR 0780), because pairing, cookies, rotation and revoking already live there and must not be
  copied. What a screen shows (`showing`) is in core too, because the device check must enforce
  it. The Screens pack is general (any business with a wall screen: slides, a message, a timer);
  gym views come from Programs and Bookings, which declare them. No gym word is in core or in the
  Screens pack.
- **Pairing by a code the TV shows,** not one typed on the TV: typing 10 characters with a remote
  is the wrong way round, and the first gym's TV already pairs by a 6-character code (to confirm
  there which way round). The code is short because it is typed by a signed-in admin, lives 10
  minutes, is single use and locks out after wrong tries. After pairing, the TV holds ADR 0780's
  credential.
- **What a paired screen may read:** only its current view, only with the arguments staff set. This
  is narrower than an audience: the screen never chooses a class or a person, so a stolen TV
  credential shows what was on the TV and nothing else.
  *Amended 2026-12-09 (decision 15):* the TV keeps its remote, so a screen may choose a view about
  no one person (`selfSelect`) for itself, a class program included; it never chooses a person. A
  stolen TV credential shows what was on the TV, or any of the views about nobody.
- **The TV page is a block** (`screens-tv`), restyled by the client like any web block. The views'
  blocks are the packs'.
- **States today and after:** home, timer, message, slides and idle are the Screens pack's views;
  classes is Bookings'; program is Programs' `programs.class`; the client view and the semi-private
  carousel are new.
- **Slides:** today raw HTML. Kept, because the gym has slides and a design guide and its assistant
  writes them, but never run as code: a sandboxed frame with no scripts and no same origin, a CSP,
  and a write-time check that says what it removed. Raw HTML in the TV page itself would let anyone
  who can write a slide (staff, or the assistant through MCP) run script on the desk origin.

### Moving the first gym's TV, all at once

The owner's answer: "All at once, when coaching has moved" (decision 11).

1. **Before:** build and try steps 4 to 6 on staging and on the owner's own TV over ADB, every view
   (home, timer, message, slides, classes, and the program, client and semi-private views). The
   gym's live TV stays on its current system and is not touched.
2. **When the gym's coaching has moved** (its programs imported, its coaches using the platform
   build), step 14 moves the TV in one go:
   - move the slides with the host's own operations (a short script in the first gym's repository
     reading its `tv_slides` and calling `x.screens.slideCreate`, dry run first), each checked; a
     slide the check refuses is listed to fix by hand;
   - install the platform's TV shell beside the old one (its own app id) over ADB, pair it, and
     make it the TV's start app the same day;
   - keep the old shell installed for a week as the way back, then remove it and retire the old
     `/tv`, its screen objects and its staff tools.
3. **Why all at once:** a TV half on each system would show platform slides beside the old
   system's programs, and coaches would control it from two places.

*Amended 2026-12-09 (decisions 13 to 17):* "when the gym's coaching has moved" is replaced by
"once steps 4 to 6 are built and its programs are imported". The move carries slides, timer, the
class program, classes, home, message and idle; the client and semi-private views come later
(step 15). The classes come from a timetable file exported from its booking system and loaded
through the booking-system connection's file source.
Coaches keep running the TV from its remote; the old staff tools retire with the old TV.

### One app

**"One app" holds, from the code.** Stage 63 decided staff use the same app as members (decision 6);
the template already keeps a staff session and a customer session apart in one app (ADR 0451); the
coach blocks exist as native blocks; and the store review of a staff-only app is the reviewer
access of stage 63 step 5. What one app needs is the staff side wired (step 7). **A person who is
both a coach and a member** has two accounts (three hats); the app holds both sessions and shows a
switch, never a mixed screen. **The TV is not the app:** it is a web page on the desk origin in a
shell, because a screen holds a device's credential and no person's.

**What the platform build lacks against the gym's own build**, in the owner's order: coach screens
(clients, a client's sessions, the live session, the semi-private swipe view: step 7), chat
(step 10, on stage 36's chat), control of the TV (step 11). Tablet layouts are step 9.

### Chat

Chat's design is its own stage, [stage 85](85-chat-between-people.md), with
[ADR 1070](../adr/1070-a-chat-is-between-people.md) (both agreed, 2026-12-01). In short, from the
owner's words (decision 10): a chat is between people. A customer has the business's chat (stage
36's shared inbox) and a private chat with each staff member they talk to, read by those two only.
A new coach is a different person, so a different chat; nothing closes. An admin opens one chat
only for a stated reason that both people see. What this section first asked a chat spec to
decide (2026-12-01) is answered there; its "coach chat" wording, and the assumption that an old
coach chat closes to new messages, are replaced.

### Testing and release

- **The owner's phone over ADB:** `pnpm android` in the app (a debug build on the connected phone,
  against staging) and `pnpm android:release` for a release build without the store. No Google Play
  account needed.
- **The TV over ADB:** `pnpm tv:build` and `pnpm tv:install` after `adb connect`.
- **TestFlight:** the iOS path exists in the template's `app.yml` and has never run. The first gym's
  repository has no `mobile.app`, no workflow and no Apple team; step 12 adds them. No `eas.json`
  is needed: the template builds with `expo prebuild` and `xcodebuild` (stage 63), which keeps the
  signing in the repository's own CI.
- **The owner's Apple account now, the gym's later.** Apple's rules for moving an app between
  accounts must be checked when it is done, not assumed here. What to check: whether an app that
  was only ever on TestFlight (never released) can be transferred at all; that TestFlight builds and
  testers do not move with it; that the bundle id cannot be used by another team while the app
  exists under the first. Because of that, the recommendation is a test app with its own bundle id
  (the store id plus `.beta`) under the owner's account, deleted once the gym's own account
  publishes the real id: nothing to transfer, and stage 63's rule that a store id never changes
  holds for the real app (question 4).

### Platform work and the first gym's repository

| This repository | The first gym's repository |
| --- | --- |
| Live updates, the ticket, `LiveRoom`, the client package's `live` (step 1) | Copying the blocks (`cos add`), `features.ts` switches (steps 8, 10, 11) |
| `sessionChange`, `classPeople`, the class type's field, the coach's reach (steps 2, 3) | Moving the slides, the TV shell installed and paired, the old TV retired (step 8) |
| Screens in core, the Screens pack, the views (steps 4, 5) | `tv` and `mobile.app` in `product.ts`, `app.yml`, the Apple secrets (steps 8, 12) |
| The TV shell, the app's staff side, ADB scripts (steps 6, 7) | Its own `src/app/live.ts`, `room-do.ts` and `src/tv/` retired once moved |
| `SplitView`, tablet layouts (step 9); the runbook (step 12) | Restyling the copied blocks to the gym's brand |

## Decided by this spec, open to override

- **One room object per client, topics as tags,** not an object per class or per screen.
- **A subscription is granted by a read,** never asked for by name.
- **Topics are declared on the object** (`live: [field]`), announced by the host after commit.
- **No data on the socket,** and a polling fallback on live screens.
- **A live change is to one session,** never to the program behind it.
- **`record.update` gains an `updatedAt` guard,** usable by any editor.
- **Removing a logged item is refused;** the coach marks it skipped.
- **The day's session falls back to the earliest one missed,** then to none.
- **A screen is a device of use `screen`;** the Screens pack is general; gym views are Programs' and
  Bookings'.
- **Pairing by a 6-character code the TV shows,** typed by an admin.
- **A screen reads only what it shows, with the arguments staff set.** *Amended 2026-12-09
  (decision 15):* or that it chose itself, for a `selfSelect` view about no one person.
- **Slides stay HTML, in a sandbox with no scripts.**
- **Phones stay portrait; tablets turn.**
- **No `eas.json`:** the template's prebuild and xcodebuild path.
- **A coach who assigns a program to a client can then read that assignment** (by its
  `assignedBy`), and no other assignment outside the people they look after. Decided by the
  coordinator on decision 12 and shown to the owner, who did not object (2026-12-01).
- **Assigning does not make the coach look after the client.** "My clients" changes only when a
  person names the coach on an assignment. Decided by the coordinator, shown to the owner without
  objection (2026-12-01).
- **TestFlight uses a separate test app on the owner's Apple account** (the real bundle id plus
  `.beta`). The real app is created once, on the gym's own account, when it publishes; staff
  reinstall once. Decided by the coordinator (the spec's question 4), so that no app is ever moved
  between Apple accounts and stage 63's rule that a store id never changes holds for the real app.

## Risks

- **A live change that never arrives** looks like a wrong program. The polling fallback and the
  TV's 5-minute re-read bound it; the live screens show a small "reconnecting" mark.
- **A release drops every socket at once** (cos-app restarts its objects). Backoff with jitter
  spreads the reconnects; if it proves heavy, the room moves to the rarely deployed cos-client-db
  Worker.
- **Any coach reaches every client's sessions** (decision 8) and assigns to any client (decision
  12): a wider reach than ADR 1001 gave. It is the owner's choice; every change keeps `changedBy`,
  and every assignment its `assignedBy`.
- **The two systems overlap** at the first gym: its own TV and app keep running until each part
  moves. The TV moves only once coaching has, all at once (step 14).
- **Apple's transfer rules** are not checked here; the separate test app avoids depending on them.
- **The device-role page on the desk origin** is shared with stage 51 step 6: build it once.

## Status

Spec agreed (owner, 2026-12-01). Each build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — PR #622 — Live updates: `live` fields on an object and `live: true` reads; a signed live ticket per read, its key derived per client; `LiveRoom` per client at `GET /api/v1/live` and the desk's `GET /live`; topics announced after every commit in cos-app and cos-runner (a tool run's answer, else the routine queue); the client hub (`createLive`, `useLiveQuery`). ADR 1031. Not announced yet: cos-runner's own crons and integrations, a restore from the Trash.

- **Step 2** — not built — needs: step 1 — Changing a client's session

- **Step 3** — not built — needs: step 1 — The semi-private class

- **Step 4** — built — PR #849 — Screens in core: the `screen` use and `showing` on `core_device` and the pairing rows (migration 1630); pairing by a 6-character code at the desk's `/screen` (`screen.pairStart`, `screen.pairPoll`, `screen.pair`); `screenViews` with `selfSelect` and their contract check; `screen.show`, `screen.list` (`screens:control`), `screen.current`, `screen.select`; the device check for a screen. ADR 1032. Left for step 5: Settings → Screens, the view blocks, the TV's live socket and remote; the `screens` pack id is a reserved core namespace.

- **Step 5** — built — PR #852 — The Signage pack and the views: the pack is `signage` (`screens` is a core permission namespace); `signage.slide` with the HTML check at write and the sandboxed, CSP'd frame; screen settings in core (`screen.configure`, migration 1631: home view, quiet hours, interval); the `screenPage` contract field and the TV page (`signage-tv`) with the live socket and the remote; the menu, message, timer, slides and clock views; `programs.class`; Bookings' classes view from the timetable file through core's `outside.classes`; the Screens place (control and slides) and its operations on MCP; the first gym's TV ported (home tiles, quick timers, timer modes and presets, beeps, remote keys, the program's pages at every level, offline replay, the idle clock); a timer runs over a view (`over`, migration 1880); `screen.current`'s `version` and `screen.select`'s `basis`; Programs' `setup` lane kind and an empty target. ADR 1032's note of 2026-12-09. Not built: names shown as first name and last initial (with step 15's person views), the e2e journey (needs step 2's `sessionChange`); slides' library pictures wait for the desk origin to serve media (issue #851). **Issue #851** — built — the TV's page fetches each picture as the screen (`screen.picture`) and draws the slide with its own copy (ADR 1032's note of 2026-12-11).

- **Step 6** — built — PR #850 — The TV shell in the template: `templates/client/apps/tv-android` (Kotlin WebView on Android TV and Google TV: leanback banner, landscape, screen kept on, full screen, reload when the network comes back, the last frame kept and shown instead of a blank page; the remote's arrows, OK and media keys passed to the page, Back sent as Escape and never leaving the app from the page's top level), loading the desk's `/screen`; `tv` in `product.ts` (`tvBuild`: `https://desk.<hostname>/screen` or `tv.desk`), written to `tv.properties` by `cos client generate` and checked by `cos app check`; `cos create --with-tv`; `pnpm tv:build` and `pnpm tv:install` with the adb runbook (its README). ADR 1032's note of this date. Not run on a TV here (no TV on this machine): the APKs were built locally.

- **Step 7** — not built — needs: step 2, step 3 — The coach's screens in the app

- **Step 8** — not built — needs: step 5, step 6, step 7, the first client — On the owner's phone and the TV

- **Step 9** — not built — needs: step 7 — Tablet layouts

- **Step 10** — not built — needs: step 7, stage 36 step 4, stage 85 step 5 — Chat in the app

- **Step 11** — not built — needs: step 5, step 7 — Control of the TV in the app

- **Step 12** — not built — needs: step 9, the first client — TestFlight for the gym's staff

- **Step 13** — not built — needs: step 5, step 7 — Docs and the notes

- **Step 14** — not built — needs: step 5, step 6, the first gym's programs imported, the first gym's timetable file loaded — The first gym's TV moves, all at once

- **Step 15** — not built — needs: step 3, step 5 — The client view and the semi-private carousel

## Questions for the owner

None open. His answers are decisions 8 to 17 under "Decided by the owner"; question 4 (the test
app) is under "Decided by this spec". Chat's questions are [stage 85](85-chat-between-people.md)'s.
The coordinator's assumption that an old coach chat closes to new messages is void (decision 10).
