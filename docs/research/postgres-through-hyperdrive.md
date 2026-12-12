# The Postgres handle through Hyperdrive, measured

Stage 67 step 1 built the Postgres handle (`packages/db/src/postgres.ts`) and proved it against a
local server. This note records what it does through a real Hyperdrive to Neon, measured on
2026-12-08 with the proof Worker `apps/pg-proof` (deployed by hand, then deleted).

**Where.** The Worker ran in Cloudflare's Sydney location (SYD) and was called from Sydney. Neon:
Postgres 17, AWS ap-southeast-2 (Sydney), the direct (not pooled) endpoint. Hyperdrive with
caching off. For contrast, the same Worker was placed in Ashburn (`placement.region`
`aws:us-east-1`, Cloudflare IAD), half a world from the database. Times are milliseconds measured
inside the Worker, 20 runs each unless said, median and p90.

## The answer in short

- **Pipelining survives Hyperdrive, on the Worker's side.** A whole unit crosses from the Worker to
  Hyperdrive once: from IAD a read unit costs what a bare `SELECT 1` costs (223 against 219),
  where the same statements awaited one by one cost four times as much (871).
- **But Hyperdrive sends each Sync to Postgres one at a time.** pg's pipeline mode ends every
  statement with its own Sync, and each one costs a round trip from Hyperdrive's pool to Neon
  (about 2 ms in Sydney). Beside the database a read unit (4 Syncs) costs about twice a bare query
  and a batch of 20 statements about ten times.
- **One Sync per unit costs one round trip, whatever the size.** Sent as one message group, a read,
  a batch of 5 and a batch of 22 statements all cost about a bare query (7 ms), and the database
  runs the group as one transaction: a refused write or a failed statement rolls it all back.
  This is what the handle should do (below).
- **Isolation holds.** 200 interleaved reads of two schemas: none saw the other's row. The path is
  never left on a connection, and Hyperdrive does not even keep a session `SET` for the same
  client's next statement.
- **A 30-read page costs about 350 ms beside the database** (one Sync per statement), and seven
  seconds with the Worker in IAD. Where the Worker runs matters more than anything else here.

## What was seen

### 1. Units through Hyperdrive

A read (`BEGIN READ ONLY`, the path, the statement, `COMMIT`), a batch of three writes and a
failed batch (an insert, then a duplicate key) all ran through the handle. The failed batch threw
`23505` and kept nothing; the connection was idle and reused after it. A write through
`readOnly()` was refused (`ReadOnlyDatabaseError`); a single delete through `query` reported its 2
rows; `size()` answered.

### 2. Round trips

| Work | SYD median | SYD p90 | IAD median | IAD p90 |
| --- | --- | --- | --- | --- |
| Bare `SELECT 1` | 5 | 5 | 219 | 221 |
| A read unit, the handle (4 Syncs) | 11 | 15 | 223 | 226 |
| A batch of 5, the handle (9 Syncs) | 21 | 27 | 232 | 236 |
| A batch of 20 `SELECT 1`, the handle (24 Syncs) | 47 | 49 | 257 | 266 |
| 5 statements awaited one after another | 24 | 28 | 1091 | 1096 |
| The read unit's 4 statements awaited one after another | 19 | 22 | 871 | 874 |
| 5 statements pipelined, no transaction | 24 | 31 | 1090 | 1096 |
| A read unit as one Sync | 7 | 9 | 229 | 232 |
| A batch of 5 as one Sync | 7 | 10 | 230 | 234 |
| A batch of 20 as one Sync | 7 | 9 | 231 | 234 |

(SYD: the final run. Earlier runs in SYD agreed within 2 ms.) From IAD a unit costs one long trip
however many statements it holds, so the pipeline reaches Hyperdrive whole. Beside the database
the handle's cost grows about 2 ms a statement, so Hyperdrive forwards each Sync on its own and
waits for it. Pipelined statements outside a transaction gain nothing at all, even from IAD; the
handle never sends those.

**Smart Placement** was deployed too: the Worker stayed in Sydney (`cf-placement: local-SYD`),
already beside the database, and the numbers matched the default placement within noise.

### 3. A schema each

Two schemas with a table of the same name and one row each; 200 reads, alternating, all at once,
over 5 connections: 0 saw the wrong schema's row. A statement with no path set failed with
`42P01` (no such table). A session-level `SET search_path` on one client was not seen by that
client's next three statements, nor by ten fresh clients.

### 4. A transaction stays on one connection

20 batches at once, each of six statements (one sets a transaction-local setting, one sleeps
20 ms): every batch ran on one server process (9 processes among them), each read its own setting
back in later statements, none saw it before setting it, and no connection kept it afterwards.

### 5. The fail-closed default path

Neon allows `ALTER ROLE CURRENT_USER SET search_path = cos_empty` for the project's owner role, and
`prepareDatabase` ran. It applies only to server connections opened after it: straight after, 2 of
6 fresh clients still had `"$user", public` (Hyperdrive's pooled connections from before); minutes
later every one had `cos_empty`. The proof reset the role's path when it finished.

### 6. A connection per request

A client of its own, opened and closed in the request: `connect()` 1 to 2 ms (Hyperdrive answers
the start-up itself), the first query 9 ms, the next 6, `end()` at once. A fresh pool's first read
unit: 15 ms in SYD, 451 in IAD (two long trips: the first unit on a new connection costs one more).
Ending works, but **every closed connection emits one `error` event, "TypeError: This socket has
been closed."** The proof listens for `error` on every pool and client, so nothing escaped
(0 unhandled rejections in all runs); without a listener that event throws, which is what step 1
saw in workerd.

### 7. A page of 30 reads

30 reads through the handle awaited one after another, with a fresh pool per page: 350 ms median
over 10 requests (291 to 497); later reads 13 ms each. With the Worker in IAD: 6.8 to 7.2 s.

## Proven and not

**Proven** on real Hyperdrive and Neon: the handle's reads, batches and failed batches work;
isolation between schemas holds under Hyperdrive's pooling; a transaction keeps one server
connection; the fail-closed path can be set on Neon; a per-request connection works and is cheap to
open; one round trip per unit holds on the Worker's side; and one Sync per unit makes a unit cost one
bare query end to end.

**Measured since, the handle itself (2026-12-08, PR #822, the same Hyperdrive and Neon, Worker in
SYD, N=20, median / p90 in ms).** `packages/db/src/postgres.ts` now sends every unit as one
message group with one Sync; `apps/pg-proof` measures the handle (its `src/one-sync.ts` copy is
gone).

| Work | ms |
| --- | --- |
| Bare `SELECT 1` | 5 / 8 |
| Read unit through the handle | 6 / 8 |
| Batch of 5 through the handle | 7 / 9 |
| Batch of 1, 2, 10, 20, 50 `SELECT 1` | 6, 5, 6, 7, 8 |
| 5 statements awaited one after another | 23 / 30 |
| A page of 30 reads awaited one after another | 275 (5 pages, 197 to 299); 8 a read |

A unit costs about one bare query whatever its size. `/one-sync`: a failure at each place kept
nothing and left the connection idle; a write in a read was refused; a batch was one transaction on
one server connection; the path after was `cos_empty`. Isolation again 0 wrong in 200; 20 of 20
batches pinned; 0 unhandled errors with the pool's listeners (137 closed-socket events caught).

**Not proven:** many Workers writing to one client at once (the lock was not loaded);
Neon's pooled endpoint; Neon waking from suspend; Hyperdrive's query cache (off, and units are
transactions anyway); a pool shared across requests; throughput and connection limits.

## What the handle should change

Items 1 and 2 are built (PR #822) and measured above.

1. **Send a unit as one Sync.** Parse, Bind, Describe and Execute for each statement, then one
   Sync, with no `BEGIN` or `COMMIT`: Postgres runs the group as one implicit transaction. A read
   starts with `SET TRANSACTION ISOLATION LEVEL READ COMMITTED READ ONLY`; a batch with the lock;
   both then `set_config` the path. Seen: a write in a read unit is refused (`25006`), a failed
   statement rolls back the group, and the connection is idle after. pg's pipeline mode cannot do
   this (it sends a Sync per query and refuses custom query objects), so it is a submittable on a
   plain pg client, as `apps/pg-proof/src/one-sync.ts`, with the handle's type readers and
   `numAffectedRows` added. Beside the database this makes a read 11 to 7 ms and a batch of 5
   21 to 7.
   *Amended 2026-12-08 (stage 67 step 9):* the first statement is now
   `SELECT set_config('transaction_isolation', 'read committed', true)`, with
   `set_config('transaction_read_only', 'on', true)` for a read. `SET TRANSACTION` applied (the
   implicit transaction runs to the Sync; a write in a read was refused) but the server warned
   "SET TRANSACTION can only be used in transaction blocks" for every unit, to the client and its
   log. `set_config` is silent; it runs after the statement's snapshot, so a session whose default
   is another level refuses the unit (`25001`) rather than running it at that level.
2. **Listen for `error` on every pool and client** `createPostgresPool` makes, so ending one
   (or the runtime closing its socket) cannot throw.
3. **Run `prepareDatabase` before a database takes traffic,** or the empty default path reaches
   Hyperdrive's older connections only as they are replaced. The path each unit sets is the guard
   that matters, and it held.
4. **Keep the Worker beside the database.** With one Sync a page of 30 reads still costs 30 trips
   between the Worker and Hyperdrive; from IAD that is seven seconds. Fewer reads a page, or the
   Worker placed by the database, is the remedy ADR 1101 names.
