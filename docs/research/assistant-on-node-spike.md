# The assistant on Node: the spike (stage 72 step 1)

2026-12-15. [Stage 72](../stages/72-assistant-on-aws.md) step 1 asked whether one assistant thread
can stream across two web processes the way the spec designs it, and what it costs: one writer per
thread by a Postgres advisory lock held for the turn, and a turn's events written to a table in
small batches and announced with `NOTIFY`, heard on each process's one listening connection. It can.
The script is `apps/pg-proof/scripts/turn-stream.mjs`; this page records a run of it.

## What was run

- **Two processes,** each with its own pool and its own listening connection, against the local
  Postgres 17 (`cos-postgres`), in a database of the script's own. The first takes the thread's
  lock (`pg_try_advisory_lock(hashtextextended('user:…', 0))`) on a connection it keeps and writes
  the turn; the second holds the "window" and reads.
- **A turn** is 400 events, one every 20 ms (50 a second, a fast model's stream). The writer puts
  each batch in one statement: the rows (`INSERT … VALUES`) and `pg_notify` in the same
  transaction, so the notice is delivered at commit. The notice carries only the thread and the
  last sequence number.
- **The reader,** on each notice, reads the rows after the last one it forwarded
  (`WHERE thread = $1 AND seq > $2`), one read at a time (a notice during a read asks for one more
  read). Each event carries the time it was made; the delay is from then to the read that returned
  it.
- **Batches** of 1, 4, 8 and 16 events, and by time: whatever has gathered every 50, 100 and 250 ms.

## What it found

| Batch | Writes | p50 delay | p95 delay | Max | Commits in the database |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 event | 400 | 5 ms | 15 ms | 50 ms | 1,183 |
| 4 events | 100 | 43 ms | 70 ms | 148 ms | 250 |
| 8 events | 50 | 84 ms | 152 ms | 171 ms | 109 |
| 16 events | 25 | 168 ms | 316 ms | 341 ms | 49 |
| every 50 ms | 101 | 45 ms | 89 ms | 147 ms | 201 |
| every 100 ms | 68 | 75 ms | 151 ms | 250 ms | 163 |
| every 250 ms | 31 | 149 ms | 277 ms | 327 ms | 65 |

- **The path itself is fast.** With a write per event the other process has it in 5 ms at the
  median: the commit, the notice and the read. Everything above that is the batch waiting to fill.
- **The cost is a commit per write and a read per write per listening process.** Commits counted in
  `pg_stat_database` include the reader's reads. At 50 ms a turn is about 20 small transactions a
  second while it streams, plus 20 reads a second for each other process holding a window for that
  person.
- **WAL** was measured too, but the server was shared with other test runs at the time, so its
  figures are not this script's alone and are not given here.
- **One writer.** The second process's `pg_try_advisory_lock` was refused while the first held it.
- **A crash frees the thread.** The writer was killed (`process.exit` with the lock held, as a crash
  or a deploy's restart would) and the lock was free again 135 ms later: the server ends the
  session when the socket closes. Within seconds, as criterion 3 asks.

## What the build takes from it

- **Flush every 50 ms, or at once when the turn ends,** not by count: a person sees text about as
  smoothly as on the Durable Object (whose frames went out per token over one socket), at a median
  of about 45 ms, and a turn costs about 20 commits a second while it streams. A count alone would
  hold a slow model's few words back for seconds.
- **The process that runs the turn sends its own sockets the events directly** and writes them for
  the others; only another process reads the table. A window on the same process (the usual case,
  one web process) costs no read.
- **Streaming is acceptable;** there is nothing to take back to the owner (the spec's step 1 said
  to return to the owner if it were not).
- **Not measured:** the box's own disk (a t4g.small's gp3 volume) and many turns at once. Stage 70's
  spike measures the box under load; this design's load is a commit per running turn every 50 ms.
