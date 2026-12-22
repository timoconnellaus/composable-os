# ADR 1101: Postgres is the only database, and Workers for Platforms is not used

Status: accepted, 2026-12-08 (the owner's interview "Hosting architecture: tenancy, Workers for
Platforms, Postgres", `.kim/plans/2026-12-08-hosting-architecture-tenancy-workers-for-platforms-postgres.md`).
Nothing here is built. Reverses one refusal in [ADR 1100](1100-two-targets-cloudflare-and-aws.md)
and amends ADRs [0002](0002-d1-real-tables.md), [0210](0210-hosted-deployments-on-workers-for-platforms.md),
[0610](0610-three-homes-for-a-client-hosted-by-default.md),
[0611](0611-one-host-a-database-per-client.md) and
[0612](0612-clientdb-a-durable-object-behind-the-d1-interface.md). The database move is designed in
[stage 67](../stages/67-postgres.md), whose spec the owner agreed the same day.

## Context
Three things stood on 2026-12-08.

- **Two databases were planned.** ADR 1100 kept SQLite on Cloudflare (D1 for one client, a Durable
  Object per client on a host of many, ADR 0611) and added Postgres for AWS. It named the standing
  cost itself: every migration and every trigger written twice, a dialect module, two error
  mappers, two test runs and one portable SQL subset for dashboards. It refused "Postgres
  everywhere" because that reversed stage 66's database per client and took D1 from installs it
  served well.
- **Workers for Platforms was still in two places.** The stage 10 control plane deploys a set of
  Workers per customer into a dispatch namespace; stage 46's checks on a real namespace showed
  such a host cannot bind its own Workers to each other, consume a queue or run a Workflow there,
  and the control plane was never deployed. Stage 66's decision 12 planned a namespace for a
  bespoke client's web app, not built.
- **No client is live,** and the owner now says the AWS target is certain and wanted as soon as
  possible.

The owner's reasoning: with AWS certain, one database on both targets is more flexible than two,
and queues, messaging, workflows and vectors can all sit on Postgres, so fewer of the host's parts
are Cloudflare's own. He was offered a spike that timed real pages from a Worker to Postgres
before deciding and declined it, and declined a timing step in the build: there are no customers
to put at risk.

## Decision
1. **Postgres is the only database, on Cloudflare and on AWS.** D1, the SQLite migrations and the
   per-client Durable Object database (`ClientDb`, ADRs 0612 and 0614) are replaced. There is one
   dialect, one set of migrations, one set of trigger rules and one test run.
2. **A schema per client in one Postgres database.** ADR 0611's rule is kept as written: no table
   gains a client column, and the client exists only in the registry, in names and in key
   prefixes. A shared database with a tenant column on every table was offered again and not
   chosen. A client that needs a database server of its own can be given one without a code
   change.
3. **Every install needs a Postgres.** A self-hosted install and a client in its own Cloudflare
   account bring one or are given one (a hosted one, or RDS). D1 is kept for none of them.
4. **Queues, schedules and workflows are the platform's own, kept in Postgres, on both targets.**
   On Cloudflare a cron tick or a wake-up message starts the work; the work and its state are in
   Postgres. Cloudflare Workflows are not used, and Cloudflare Queues carry wake-ups at most.
5. **One fleet for every product.** Gym, trades and bespoke clients are clients of the same
   deployment of the host; a client's product is a setting of the client.
6. **Workers for Platforms is used nowhere.** The host does not run in a namespace (already
   ADR 0611). A bespoke client's own web app is a published screen version served by the host
   ([stage 75](../stages/75-screen-versions.md)), not a Worker in a namespace.
7. **The stage 10 control plane is parked.** Deploying a host into a dispatch namespace is removed
   from the deploy engine. Sign-up and billing in front of the shared host is the shape to build
   if the hosted product is ever sold by sign-up (ADR 0465 leaves that open).
8. **Postgres's own types.** Booleans, instants, dates, times and JSON become `boolean`,
   `timestamptz`, `date`, `time` and `jsonb`; money stays whole minor units. Keeping SQLite's
   shapes for the move was recommended as the smaller port and not chosen.
9. **The Cloudflare fleet's Postgres is Neon.**
10. **AWS goes to the front of the platform's work:** the move to Postgres (stage 67), then the
   host on Node (stage 68) and the stages after it.

## What stays Cloudflare's on the Cloudflare target
- **The sandbox for pack and extension code** (Worker Loader, no network).
- **The Durable Objects behind connections, the assistant and the extension workspace,** with
  their own storage, until stages 72 and 73 say otherwise.
- **Files (R2), rate limits, key-value data and search by meaning (Vectorize),** until the stage
  that moves each. Vectors are to move to pgvector with stage 71's work, on both targets.
- **How a Worker reaches Postgres:** through Hyperdrive, with the `pg` driver.

## Consequences
- **Stage 67 is a move, not a second database.** The dialect module, the twin migrations, the
  structure and pair checks and the portable SQL subset are not built. The SQLite set is squashed
  into one Postgres baseline and deleted.
- **Stage 66's steps 1 and 2 are replaced;** steps 3 to 8 stand. The registry, every entry
  deciding the client, the client's environment and the wrappers are the seam a schema per client
  is handed out through. The registry itself moves to Postgres.
- **Speed is not measured before the move.** A client's database today is beside the code (stage
  66 step 1: a staff list in 31 ms); every query will cross a network to Postgres. This is
  accepted by the owner without a test. If a page is slow after the move, the remedies are fewer
  round trips per request and the database placed near the Workers, not a return to SQLite.
- **A second supplier.** A Cloudflare deployment depends on a Postgres provider as well as
  Cloudflare. The "Deploy to Cloudflare" install with nothing else is gone.
- **Restore before an upgrade changes.** D1 bookmarks and the Durable Object's point-in-time
  restore go. Postgres runs a migration's DDL inside a transaction, so a failed migration leaves a
  client's schema as it was; a backup before an upgrade is the provider's.
- **The work in flight keeps writing SQLite until the switch.** Stage 67 says how the switch is
  made; it is the one moment other stages wait for.
- **Stages 68 to 74 lose their second database.** Each still needs its interview; what each says
  about "both databases" is read as Postgres, and what stage 68 builds for queues, schedules and
  workflows is used on Cloudflare too.
- **COS-69 becomes the removal of namespace host deploys,** not a fix for Workflows in a
  namespace.
- **The move is a port of the code as well as the data.** With Postgres's own types, every query
  and type that treats a boolean as 0 or 1, a date as text or JSON as a string changes.
- **The first gym's host,** set up on D1 in its own Cloudflare account, is not upgraded past the
  switch; it is installed again on the fleet once the move is built. No data is carried.

## Amended 2026-12-08: one fleet for each group of products
[ADR 1180](1180-products-in-repositories-of-their-own.md): decision 5 is narrowed. Products that
are deployed together (gym and trades) share a fleet and a repository; another group (insurance,
when it comes) has a deployment and a repository of its own.

## Amended 2026-12-08: the control plane is deleted, not parked
[ADR 1180](1180-products-in-repositories-of-their-own.md) decision 9 (the owner, answering stage 92
the same day: "Delete it now as part of this stage"): decision 7's parked control plane
(`hosts/crm/apps/control`) is deleted by [stage 92](../stages/92-products-in-their-own-repositories.md)
step 8, with the deploy engine's namespace path. "COS-69 becomes the removal of namespace host
deploys" is superseded: that removal is stage 92 step 8. Sign-up and billing in front of the shared
host stays the shape to build if the hosted product is ever sold by sign-up.

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Built: stage 67's switch (step 14, PR #858) made Postgres the only database; D1, the SQLite
migrations, `ClientDb` and the D1 fleet paths are deleted. Decision 4 (queues, schedules and
workflows in Postgres) waits for stage 68; until then they stay Cloudflare Queues, cron triggers and
Workflows.

## Amended 2026-12-14: Postgres on AWS, not Neon; nothing stays Cloudflare's
[ADR 1310](1310-one-target-aws.md): decision 9 is reversed. The fleet's Postgres runs on the fleet's
own box on AWS, one database per fleet and a schema per client (decision 2 unchanged), backed up
to S3 with wal-g and a nightly dump. "What stays Cloudflare's on the Cloudflare target" no longer
applies: there is no Cloudflare target. The sandbox, the Durable Objects, R2, KV, rate limits,
Vectorize and Hyperdrive are replaced by stages 68 to 74. Decision 4 (queues, schedules and
workflows in Postgres) stands, with no Cloudflare wake-up.
