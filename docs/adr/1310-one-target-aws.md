# ADR 1310: One target: AWS

Status: accepted, 2026-12-14 (the owner's interview "Moving entirely to AWS",
`.kim/plans/2026-12-13-moving-entirely-to-aws.md`). Nothing here is built. Designed in stages
[68](../stages/68-host-on-node.md) to [74](../stages/74-live-screens.md), revised the same day as
one move, and [97](../stages/97-live-on-aws.md) (the cut-over). Reverses
[ADR 1100](1100-two-targets-cloudflare-and-aws.md)'s two targets. Amends
[ADR 1101](1101-postgres-the-only-database.md) (decision 9, the fleet's Postgres is Neon, and "What
stays Cloudflare's") and [ADR 1180](1180-products-in-repositories-of-their-own.md) (where the
infrastructure code lives). Supersedes, once stage 97 is built, the Cloudflare-specific parts of
ADRs [0006](0006-dynamic-runtime-cloudflare-computer.md),
[0163](0163-deploy-engine-over-the-cloudflare-api.md) and [0612](0612-clientdb-a-durable-object-behind-the-d1-interface.md),
and the ADRs that describe Workers, Durable Objects, Queues, Workflows, R2, KV, Hyperdrive,
Worker Loader and Cloudflare for SaaS as the host's runtime. Each of those gets a dated note when
the stage that replaces its part is built, not before.

## Context

ADR 1100 (2026-11-26) made AWS a second target beside Cloudflare, for a health product that must
keep its data in Australia. ADR 1101 (2026-12-08) then made Postgres the only database, on Neon for
the Cloudflare fleet, and stage 67 built it. Stages 68 to 74 were written to keep Cloudflare
working: each part the move touches (the assistant, connections, live screens, queues, files, the
sandbox) got a seam with a Cloudflare implementation and a Node one.

On 2026-12-14 the owner decided to move entirely: Cloudflare to AWS and Neon to AWS. Since 1101,
the fleet has gone live with one client, the gym (`ghetto`), and on 2026-12-13 it went down when
Neon's free plan ran out of network allowance.

## Decision

The owner's, in the interview of 2026-12-14. The numbers in brackets are the plan's.

### One target

1. **AWS is the only target.** Cloudflare is not kept as a second target, not even for people
   hosting it themselves. The platform is a Node host that runs on a box with Postgres. How it is
   put on AWS is a product repository's infrastructure code (decision 5). [1]
2. **The Cloudflare fleet is frozen at its current release.** The build replaces Workers code
   directly: each pull request swaps a Workers piece for its Node version and deletes the old one.
   No seam keeps two implementations, and stages 68 to 74's Cloudflare halves are not built. Once
   staging is up on AWS, screen work is checked there. A fix for the gym reaches it when the gym is
   on AWS. [9]
3. **It is the next platform work.** Screen and pack work on the gym and trades products carries
   on alongside it. [2]
4. **The order:** the host on Node (stage 68); the sandbox (69); the box and the deploy (70), when
   staging goes up; mail and models (71); the assistant, connections and live screens (72 to 74);
   then the cut-over and the removal of Cloudflare (97). [22]

### What moves now

5. **The infrastructure code is OpenTofu, kept only in the private repository** that holds the gym
   and trades products and the fleet (ADR 1180). It is never in this repository. The CRM's
   repository gets none and is not deployed. This repository publishes the host image, the sandbox
   function and `cos`. The SSM parameter `/<name>/deployment`, which `cos deploy` reads, is the
   contract between the two. [5]
6. **Only the host leaves Cloudflare now:** its Workers, Neon, and client domains. A client's own
   domain (today a Cloudflare for SaaS custom hostname) is served by CloudFront with an ACM
   certificate for that domain. The marketing site, the docs site, DNS, domain registration and
   the gym's own website stay on Cloudflare. The gym's website moves later, into the product's
   website builder (stage 55). Turnstile (on public forms) stays in use as an outside provider,
   like any other. Video stays on Stream until decision 7's stage. [6]
7. **Video waits** for the stage that moves it. Nothing live uses Stream. [7]
8. **The gym is installed again on AWS,** not copied. Its signage slides are loaded again and its
   staff invited again. Its class programs and members are not carried over, and nothing is read
   from Neon. [3]

### The shape, and its cost

9. **One AWS account holds staging and live.** The owner pays for it and sets it up. Inside it,
   each fleet has its own name prefix, and with it its own Postgres server, bucket, sandbox
   function, tofu state key and AWS credentials, each scoped to that prefix. Both fleets share the
   box and its network (decision 11); stage 70 says how each fleet's containers get only their own
   credentials. [8]
10. **Region and residency.** Everything we store stays in Sydney (ap-southeast-2). Model calls and
    outside providers may run elsewhere when that is better. [10]
11. **About US$30 a month for staging and live together.** One EC2 box (t4g.small) runs both fleets
    as containers. Each fleet has a web process, a worker process and a connections process
    (decision 17). Postgres runs on the same box, one Postgres server per fleet (a restore to a
    point in time rewinds a whole server, so staging and live cannot share one), each with a schema
    per client (ADR 1101 decision 2, unchanged). CloudFront sits in front and reaches the box through a
    VPC origin, so nothing else can reach it. The box's own public address carries calls out, so
    there is no NAT gateway and no load balancer. RDS, Multi-AZ, a load balancer, NAT and Fargate
    are switches in the tofu module, off until the owner turns one on. [4, 11]
12. **Accepted with it:** a deploy restarts a container (a few seconds); if the box dies, the fleets
    are down for minutes while a new one starts and restores; staging shares the box's CPU with
    live; losing the whole Sydney region is not covered. [11, 16]
13. **Backups.** Postgres's write-ahead log is archived to S3 continuously (wal-g), with a base
    backup nightly, for restore to any minute. A plain `pg_dump` is also taken nightly and kept 30
    days. The bucket is versioned and in Sydney only. A restore onto a fresh box is part of stage
    70's acceptance. [12, 16]

### The host on Node

14. **Queued work, schedules and workflow runs live in the client's own schema,** on a queue of our
    own: a jobs table, claims, retries, dead jobs and one firing per minute. pg-boss and Graphile
    Worker are not used: both keep every client's jobs in one shared schema. [13]
15. **Extension source is rows in the client's schema,** not a git repository. A client's backup,
    export and erase cover it. [14]
16. **Live screens:** a write sends a Postgres NOTIFY in its own transaction; the notice names only
    the kind of record that changed (`bookings.booking`); each screen showing that kind reads again
    through the ordinary operations. Each process holds one LISTEN connection. The topics a screen
    subscribes to keep the shape ADR 1030 built (a kind, optionally narrowed by a field); only the
    Postgres notice is coarse, so narrowing it later changes the server alone. [18] *Amended by decision 37:
    the notice carries the topic, not only the kind.*
17. **Connections run in a separate small process,** the only one that decrypts and holds
    provider credentials. Gatekeepers become modules in it, not Workers. Web and worker reach it
    with a local call. The key that decrypts credentials is given to the connections process
    alone. [17]

### Code we did not write

18. **Pack code, extension code and Code Mode scripts run in a Lambda function with no network,
    one call per run** (ADR 1100's decision, kept). The boundary is the function's microVM. A warm
    copy serves one client only: its key includes the client. The function's one network path is
    back to the host process that invoked it, carrying a token good for that run alone; every
    deploy checks this from inside the function. [15]
    *Amended 2026-12-15:* the account was refused Lambda's tenant isolation mode, so "its key
    includes the client" is met by one function per client, created and removed with the client
    (stage 69 decision 13). Moving to tenant isolation as clients grow is issue #920.
19. **The accepted wait:** about 100 ms more on a warm tool call, about 1.5 s on the first call
    after a quiet spell, 5 s for an automation's first step. No provisioned concurrency. Stage
    69's spike measures against these figures before anything is built on the function. [15]
20. **Code Mode is kept.** The MCP `code` tool's script is passed to the same function as data.
    Its one-script-per-user lock moves from a Durable Object to a Postgres lease; its limits (100
    host calls, a 256 KB result, 30 s, a rate limit per user) are unchanged. Dropping it, so that
    no outside code runs anywhere, was offered and not chosen. [23]
21. **The builder's checks** (an extension's tests before it is saved) run as a Fargate task per
    run, in a subnet with no route out, torn down after. A container on the box was offered and
    not chosen: it would share a kernel with every client's database. [19]

### Mail, models and the rest

22. **Mail goes through SES in Sydney.** A client sends from `<client>.composableos.dev` until it
    adds DKIM records for its own domain, then from its own domain. Sending from a person's Gmail
    or Microsoft 365 mailbox is connection work after stage 73, not part of the move. Staging sends
    from `<client>.staging.composableos.dev`, so the two fleets never share an address. [20, 21]
23. **Models through Bedrock,** through the Australian inference profile where a model has one,
    otherwise the US. Code still asks for a model role, never a model id. Search by meaning moves
    to pgvector. [21]
24. **Release and deploy.** This repository's release publishes the platform (the packages, `cos`
    and the sandbox function). The fleet's host image, which compiles in the gym and trades
    products (ADR 1180), is built by the private repository with `cos release build` and pushed
    to a private GHCR package; the box pulls it. `cos deploy` reaches the box through SSM Run Command: no SSH and no
    open port. [21]
25. **Tests run in Node against a real Postgres.** workerd and the Workers test pool are removed.
    Local development is Node and Postgres in Docker, with the sandbox run in a child process. [21]

## Amended 2026-12-14: the owner's answers to the revised specs

The same day, after stages 68 to 74 and 97 were written, the owner answered what they raised:

26. **The builder's checks run as a Lambda function built from the checks image,** in subnets with
    no route out, not as a Fargate task. Fargate would need private ECR endpoints (about US$20 to
    30 a month); Lambda pulls its image outside the network. This replaces decision 21's Fargate.
27. **Stage 74 (live screens) is built straight after stage 68.** The gap from the switch to Node
    until stages 72 and 73 land (no assistant, builder chat or connections on Node) is accepted.
28. **The gym moves to AWS after stage 71** (mail and models), before stages 72 and 73.
29. **The gatekeepers no product uses** (Slack, ZoomInfo, web search, MCP, accounting, booking
    system, and the Google and Microsoft services other than calendar) are deleted in stage 73,
    not ported. One comes back when a product needs it.
30. **A client repository's `cos deploy` to Cloudflare and the single-client install** are
    deleted in stage 97. The AWS deploy is the only one.
31. **The box starts as a t4g.small.** Stage 70's spike measures its memory; it moves up if needed.
32. **The Cloudflare fleets' Neon projects are deleted with no copy** when they are shut down.
33. **The live fleet is left down.** It stopped on 2026-12-13 when Neon's free allowance ran out,
    and no one is using it. Neon is not upgraded; the gym is set up again on the AWS fleet.

## Amended 2026-12-14: the open questions of the specs

The owner answered the questions left in stages 70, 73, 74 and 97 in a second interview the same
day.

34. **The containers on the box are plain Docker, driven by SSM Run Command,** not ECS on the box:
    fewer moving parts on one box (stage 70).
35. **A client's own domain is a tenant** on the fleet's multi-tenant CloudFront distribution,
    with a CloudFront-managed certificate; a distribution per domain only if stage 70's spike
    finds tenants unfit.
36. **Text messages go through Telnyx;** Google calendar comes before Microsoft (stage 73). Calls
    come later, and Telnyx does texts and calls under one account, where AWS's own SMS service
    has no real calls. Telnyx stores what passes through it where it chooses, as any outside
    provider does; decision 21 still holds for what we store.
37. **A live notice carries its topic,** the client and the topic that changed
    (`bookings.booking.occurrence=<id>`): an id, never a field's content. This amends decision 16,
    which named only the kind. A phone watching its own session hears only about that session.
38. **The staff screens that go live** are Front desk, Class list, the appointments day view and
    the roster in stage 74; the till and the door's check-in list in their own stages.
39. **The cut-over has no window.** No one uses the live fleet, so stage 97 runs as soon as its
    needs are built, with the owner's approval of each live step.
40. **Stages 68 to 74 and 97 are agreed** for building.

## Consequences

- **Stages 68 to 74 are revised as one move,** and stage 97 added for the cut-over. Their
  Cloudflare halves (the queue on a Worker woken by a message, the Durable Object thread host,
  `LiveTopics`, gatekeepers left on Cloudflare) are removed from the specs. The owner agreed them
  on 2026-12-14 (decision 40).
- **Every ADR that names a Cloudflare part as the host's runtime becomes history** as its stage
  lands. `docs/architecture.md` describes Cloudflare as built until then, with a note pointing
  here.
- **The platform stops being a "Deploy to Cloudflare" product.** A person hosting it themselves
  needs a box with Postgres and an AWS account for the sandbox. What the site says changes when
  something is built (`apps/marketing/SITE.md`), not before.
- **There is no fleet in between.** The live fleet is down from 2026-12-13 until stage 97
  (decision 33). The gym runs on its current system until then.
- **One box is a single point of failure.** It is chosen for cost while there is one client.
  The way out is in the module (Fargate tasks, RDS, a load balancer) and needs no code change.
- **The sandbox stays a network call.** Every pack tool pays the wait in decision 19, which is the
  cost of a microVM boundary on code the platform did not write.
- **Not decided here:** video (Stream), offline use on a phone (a sync product was raised and set
  aside), and sending from a person's own mailbox.
