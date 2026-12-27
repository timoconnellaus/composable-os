# ADR 2601: Several saves as one unit

Status: accepted and built, 2026-12-25 (issue #1326, part 2). Rests on
[ADR 2600](2600-proved-packs-run-in-the-host-process.md). Amends
[0014](0014-kysely-for-core-schema.md) (interactive transactions are refused) and
[0404](0404-behaviours-are-the-vocabulary.md) (a tool's calls are not one transaction). No pack uses
it yet, and nothing changes for one that does not.

## Context

An operation's writes are one transaction: its handler queues them and the pipeline sends them as
one batch, holding the client's lock. A tool that calls four operations makes four transactions.
Database handles refuse a transaction held open between statements because the first deployment
target had none. The host now holds a Postgres connection pool, and with ADR 2600 a pack's code
runs beside it, so nothing has to be held open across a network.

## Decision

1. **A tool asks for a unit in code:** `await ctx.together(async (ops) => { … })`. Every operation
   called through `ops` commits with the others or not at all. It is an addition; a tool that does
   not use it is unchanged.
2. **It exists only for a pack running in the host.** In the sandbox it is refused with a plain
   error, by the SDK and by the host, never run as separate saves: the client's lock would be held
   while a sandbox answered. So a pack uses it only once it is proved, and from then on it cannot be
   put back in the sandbox for the tools that use it. The change that first uses it in a pack says so.
3. **One transaction on one connection.** It takes the client's lock first, as every write does,
   and a call in the unit reads what earlier calls in it wrote. It is short by rule: a limit on
   calls and on time. The host enforces both, and so does Postgres, because an endless loop in the
   pack would stop the host's own timer while the lock is held: the transaction sets
   `idle_in_transaction_session_timeout` and `statement_timeout`, local to itself. The first ends a
   unit whose code has stopped sending statements. The server closes the connection, rolls back and
   frees the client's lock, though the loop still holds its process (ADR 2600).
4. **Every check runs for every call, as it does now.** Permissions, the grant, the policy gate,
   behaviours, and one audit row per call, as `extension:<id>`. A unit is not an operation and
   gives no authority.
5. **Any failed save undoes the whole unit,** even if the pack catches the error, and so does an
   operation the unit may not use or one call too many. A read that found nothing, or was refused,
   does not: the pack may go on. A statement the database refused does, a read's included, because
   Postgres ends the transaction with it.
6. **Approvals are all or nothing too.** If any call in the unit would wait for a person, the unit
   fails and says which. Nothing is queued: half a unit cannot wait. A tool whose work may need
   approval has a risk class that sends the whole tool for approval, as today.
7. **Audit.** The rows of calls that succeeded commit with the unit. When it fails, those rows go
   with it, and the refusal or failure that ended it is written afterwards in a transaction of its
   own, so a refused attempt is always recorded. So is a read that is audited (restricted text): the
   pack has read it, whatever became of the unit. Run history shows the calls that were undone as
   undone.
8. **What others hear waits for the commit.** Live updates, events and follow-on work of the calls
   in a unit are sent once, after it commits, and not at all if it does not.
9. **Caches stay right because of what may be called.** In-process caches are kept per client
   database, and the unit's handle counts as the same database. None of the listed operations
   (point 11) changes what such a cache holds (the registry of objects, the approval policy, staff
   rights), so a unit that is undone leaves nothing wrong behind.
10. **Rate limits are not given back.** They are counted in the process and stop floods, so a call
    in a unit that was undone still counts. Limits held as rows are part of the transaction and
    roll back with it, except where one exists to count failed attempts: that is written apart.
11. **A reviewed list of operations** may be called in a unit
   (`packages/core/src/unit-operations.ts`): making, changing, trashing, restoring and reading
   records, tasks and activities, and reading a person or an organisation. The pipeline holds every
   call to it, a handler's own nested calls included. Everything else is refused: another
   extension's tool, a gatekeeper, a model, a SQL query (it opens a transaction of its own),
   anything of risk `schema` or `extension`. An operation joins the list when someone has read that
   it only reads and queues writes.
12. **While a unit is open the run does nothing else.** `ctx.ops`, storage, models and gatekeepers
   are refused until it ends (the log is not): a save outside it would wait for the lock it holds,
   and a call to another service would hold the lock for as long as that took. Its own calls run one
   at a time, and one the pack did not wait for is still waited for.
13. **The limits** are 20 calls and 5 seconds, or what is left of the run's time if that is less.
   Waiting for the client's lock counts.
14. **Not for a customer's call yet.** A tool a customer or a device called is refused a unit: their
   calls take another path through the pipeline, with its own checks and counts, that has not been
   read for this. Nor for Code Mode, or a tool declared to read only.
15. **Dry runs do not open one.** A dry run of a tool runs read operations only, and an automation's
   test run simulates each call in order. The test is held to the same list, limits and approvals,
   and shows no save the real run would undo.
16. **No retry inside.** A choice of assignee, and a discount's last use, are tried again when
   another save got there first. In a unit nothing can: it holds the lock before it reads.

## Consequences

- Shared rules stay in core. A unit joins operations; it does not let a pack write to a table, and
  it is not a way to hold a rule two packs share. That is still a behaviour.
- While a unit is open the client's other writes wait for it, which is why it is short.
- A unit holds one of the process's pooled connections for as long as it is open, and other reads of
  the run may take a second. With every connection held by units they would wait for each other until
  the time limit undid them, so a unit stays rare and short.
- `createTestHost` gives a pack's own tests a unit that puts its records back. `together: false`
  makes it refuse, as the sandbox does.
