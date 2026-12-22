# ADR 1031: Live updates as built

Status: accepted, 2026-12-01 (stage 83 step 1). Builds ADR
[1030](1030-live-updates-screens-and-the-live-session.md) decisions 1 to 4 and records what
building them decided that the spec left open. The spec is
[`docs/stages/83-live-session-tv-and-app.md`](../stages/83-live-session-tv-and-app.md).

## Context

ADR 1030 says what live updates are: a room per client says "changed", a ticket from a read grants
a topic, topics are declared on the object and announced by the host after every commit, in
cos-app and cos-runner. Four things were left to the build: how a commit in cos-runner reaches a
room that lives in cos-app, where the ticket's key comes from, where a socket's topics are kept,
and how often a caller's standing is read.

## Decision

1. **A commit in cos-runner reaches the room two ways.** cos-runner cannot bind to cos-app (cos-app
   binds to it, and the deploy refuses a cycle; the routine queue exists for the same reason, ADR
   0343).
   - **A tool's run returns its topics with its answer.** Every operation call a tool's run makes
     collects the live topics it committed (`RunState.changed`); the run's result carries them
     (`RunToolResult.live.changed`), and the tool's operation, in whichever Worker called it, hands
     them to its own commit (`ctx.live.relay`), which announces them with its own. A coach's change
     made by a pack's tool reaches the room as fast as one made in cos-app.
   - **Any other commit there goes on cos-routine-delivery.** An automation's step or a Code Mode
     script sends one `{ v: 1, kind: "live", topics }` message after the answer (`waitUntil`),
     never failing the write; cos-app's consumer of that queue passes it to the client's room.
     The queue already carries cos-runner's messages to cos-app, is kept apart per client, and its
     consumer's batch wait (5 seconds) bounds how late such a change is heard.
2. **The ticket's key is derived from the client's staff auth secret** by HKDF under its own
   purpose (`cos-live-ticket:v1`), as the person-code keys are (ADR 0783). That secret is already
   derived per client on a many-client host (ADR 0616) and set on every deployment, so no new
   secret is stored; the ticket also names the client, which the room checks.
3. **A socket's topics are in the room's own SQLite,** numbered per socket in the order its
   tickets named them. A socket's tags are fixed when it is accepted, before its first message, so
   they cannot hold topics, and an attachment holds 2 KB. A socket's tickets are taken one at a
   time in arrival order, so the app's numbering, counted from the tickets it sent, is the room's.
4. **A caller's standing is read before every message the room sends,** once per caller per
   message, and when a ticket arrives: a device not revoked, an account active, and a session not
   signed out where the ticket names one (a native app's, a customer's). A staff browser session is
   not named (the adapter does not know it), so signing one out ends its tickets when they lapse,
   at most 10 minutes later, or at once when the account is deactivated.
5. **The client package's hub** (`createLive`) is one socket per host; it opens only while
   something is watched, sends `ping` every 30 seconds (answered without waking the room), and on
   any close reconnects with backoff and reads every watched query again.

## Not announced in this step

- Commits cos-runner's own crons and integrations make outside a tool or automation run (the
  minute cron's payment and order steps, mail sync, notification delivery). No object they write
  declares a live field yet; a step that declares one they write (Bookings' booking, stage 83 step
  3) gives them the queue's hook.
- A record restored from the Trash (its change carries no values) and the calls a tool's run made
  before the tool failed (the failed call has no commit to announce with).

## Consequences

- The HTTP contract gains `live: true` on a live read and `live` beside `data` in its answer.
  Additive (ADR 0417).
- cos-app has a new Durable Object class under migration tag v4, `LIVE_ROOM`, kept apart per
  client. A release restarts every room; the hub reconnects and reads again.
- The routine delivery queue carries two kinds of message; its consumer tells them apart by
  `kind`.

## Considered

- **A Durable Object binding from cos-runner to cos-app's room:** a binding cycle on a first
  deploy. Refused.
- **The room in cos-runner:** reachable from both, but the runner's main module is near its budget
  and the spec places the room in cos-app. Refused.
- **Every runner commit on the queue:** one path, but a coach's change would wait for the queue's
  batch. Refused for tool runs.
- **A new secret for tickets:** another secret to set, seal and rotate on every deployment, for a
  key that can be derived. Refused.

## Note, 2026-12-15: superseded on Postgres

Stage 74 moved live updates onto the Node host. As built there:
[ADR 1312](1312-live-updates-on-postgres-as-built.md).

- **Decision 1 is superseded.** Every process commits through the same pipeline, and each write
  puts its own `NOTIFY` in its transaction, so a tool's run no longer returns its topics
  (`RunToolLive.changed` deleted) and nothing goes on the routine queue for a live change. Of the
  "Not announced in this step" list, any commit made through the pipeline now announces itself,
  in whichever process it runs.
- **Decision 3 is replaced.** A socket's topics are in the web process's memory, numbered per
  socket in the order its tickets name them, as the room numbered them.
- **Decisions 2, 4 and 5 hold:** the ticket's key, the standing read once per caller per message
  sent (now per flush of a scope's notices), and the client package's hub.
- **Consequences.** `LIVE_ROOM` is gone; `wrangler.jsonc` records the class's deletion (v6). The
  routine queue is gone with stage 68, its messages jobs in the client's schema.
