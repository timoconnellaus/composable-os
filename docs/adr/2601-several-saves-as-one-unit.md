# ADR 2601: Several saves as one unit

Status: proposed, 2026-12-25 (issue #1326). Not built; part 2 of the issue builds it and records
here what changed. Rests on [ADR 2600](2600-proved-packs-run-in-the-host-process.md). It will amend
[0014](0014-kysely-for-core-schema.md) (interactive transactions are refused) and
[0404](0404-behaviours-are-the-vocabulary.md) (a tool's calls are not one transaction).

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
   error, never run as separate saves: the client's lock would be held while a sandbox answered. So
   a pack uses it only once it is proved, and from then on it cannot be put back in the sandbox for
   the tools that use it. The change that first uses it in a pack says so.
3. **One transaction on one connection.** It takes the client's lock first, as every write does,
   and a call in the unit reads what earlier calls in it wrote. It is short by rule: a limit on
   calls and on time, enforced by the host and by the server's own timeouts.
4. **Every check runs for every call, as it does now.** Permissions, the grant, the policy gate,
   behaviours, and one audit row per call, as `extension:<id>`. A unit is not an operation and
   gives no authority.
5. **Any failed write fails the whole unit,** even if the pack catches the error. A failed read
   does not.
6. **Approvals are all or nothing too.** If any call in the unit would wait for a person, the unit
   fails and says which. Nothing is queued: half a unit cannot wait. A tool whose work may need
   approval has a risk class that sends the whole tool for approval, as today.
7. **Audit.** The rows of calls that succeeded commit with the unit. When it fails, those rows go
   with it, and the refusal or failure that ended it is written afterwards in a transaction of its
   own, so a refused attempt is always recorded. Run history shows the calls that were undone as
   undone.
8. **What others hear waits for the commit.** Live updates, events and follow-on work of the calls
   in a unit are sent once, after it commits, and not at all if it does not.
9. **Refused inside a unit:** another extension's tool, a gatekeeper, a model, an operation with
   work that can only be done after its own commit, and anything of risk `schema` or `extension`.
   None of these can be rolled back.
10. **Dry runs do not open one.** A dry run of a tool runs read operations only, and an automation's
    test run simulates each call in order.

## Consequences

- Shared rules stay in core. A unit joins operations; it does not let a pack write to a table, and
  it is not a way to hold a rule two packs share. That is still a behaviour.
- While a unit is open the client's other writes wait for it, which is why it is short.
- What remains to settle in the build: a choice of assignee that retries on a clash, and SQL
  queries, which open a transaction of their own.
