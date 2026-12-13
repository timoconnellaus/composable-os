# Moving entirely to AWS

**Direction (owner, 2026-12-14):** Cloudflare to AWS and Neon to AWS, all of it. The infrastructure code is OpenTofu, kept in the product repositories and not in the public platform repository.

## What this changes from what was agreed
- **ADR 1100 (two targets).** It becomes one target. Cloudflare stops being a target, not a second one kept alongside.
- **ADR 1101 decision 9 (the fleet's Postgres is Neon).** Replaced by Postgres on AWS.
- **Stage 70's `infra/aws` module in this repository.** It moves to the private gym/trades repository only.
- **Stages 68 to 74** were written as a second target. They get rewritten as a move.

## Already decided (stages 69 and 70, 2026-11-26), as first assumed
_Superseded where the decisions below differ: one EC2 box, not ECS; Postgres on the box, not RDS._
- Host: Node on ECS Fargate (`web`, `worker`, plus an `operator` task for migrations and client commands)
- RDS Postgres, one schema per client; S3 for files; Secrets Manager and KMS
- Pack and extension code runs in a Lambda function with no network, one call per run
- Region ap-southeast-2. Mail goes through SES, models through Bedrock, vectors through pgvector
- Tofu creates the infrastructure; `cos deploy` runs migrations and rolls the release

## What runs on Cloudflare today
app and runner Workers (Durable Objects, Queues, Workflows, cron, R2, KV, rate limits, Worker Loader, Hyperdrive), 13 gatekeeper Workers, checks (Containers), operator, front, marketing and docs (static assets), Email Service, Stream, Cloudflare for SaaS (client domains such as admin.ghettomovement.com), DNS for composableos.app and .dev.

## Decisions
1. **One target: AWS.** The Cloudflare code is deleted once live has moved. This reverses ADR 1100's two targets.
2. **It is the next platform work.** Gym and trades screen work carries on alongside it.
3. **The live gym is reinstalled fresh on AWS,** and what matters is entered again. No dump from Neon and no replication. The signage slides are loaded again and staff are invited again. Class programs and members are not carried over.
4. ~~RDS for PostgreSQL, one instance.~~ Superseded by 11. Multi-AZ only when the owner says so, not by default on live. Stage 70's module defaults it to off.
5. **The tofu lives only in the private gym/trades repository.** The CRM repository gets none and is not deployed. The public repository publishes the host image, the sandbox function and `cos`. The SSM parameter that `cos deploy` reads (`/<name>/deployment`) is the contract between them.
6. **Only the host leaves Cloudflare for now.** That covers the Workers, Neon, and client domains (Cloudflare for SaaS moves to CloudFront with an ACM certificate for each domain). The marketing and docs sites, DNS, domain registration and Ghetto's own website stay on Cloudflare. Ghetto's website moves later, into the product's website builder.
7. **Video waits** for the stage that moves it. Nothing live uses Stream.
8. **One AWS account holds staging and live.** The owner pays for it and sets it up. Staging and live are separated inside it by name prefix: their own VPC, database, bucket, tofu state key and IAM roles scoped to their prefix.
9. **The Cloudflare fleet is frozen at its current release.** The build replaces Workers code directly, with no seam that keeps two implementations: each PR swaps a Workers piece for its Node version and deletes the old one. Staging on AWS becomes where screen work is checked once it is up. Fixes for the gym reach it when it is on AWS.
10. **Data residency: what we store stays in Australia** (Sydney). Model calls and outside providers may be elsewhere when that is better. This settles stage 71 Q2–3, stage 72 Q1–2 and stage 73 Q2 for a gym or tradie fleet: the stronger models are allowed, voice is allowed, outside MCP connections are allowed.
11. **About US$30 a month for staging and live together.** One EC2 box (t4g.small) runs both fleets as containers, each with its own web and worker process. Postgres runs on the same box, one database per fleet, and replaces RDS (this supersedes decision 4). CloudFront sits in front through a VPC origin, so only CloudFront can reach the box. The box's own public address carries calls out, so there is no NAT and no load balancer. Pack code still runs in the Lambda sandbox. Accepted: a deploy blips, the fleet is down for minutes if the box dies, and staging shares CPU with live. The load balancer, NAT, Fargate, RDS and Multi-AZ stay switches in the tofu module.
12. **Backups: WAL archived continuously to S3 (wal-g), with a nightly base backup, plus a nightly pg_dump kept 30 days.** Point-in-time restore to the minute. The bucket is versioned and in Sydney. A restore drill onto a fresh box is part of the build's acceptance.
13. **Queued work lives in the client's own schema** (13a), **on a queue of our own** (13b): a jobs table, claims, retries, dead jobs and one firing per minute. pg-boss and Graphile Worker are not used.
14. **Extension source is rows in the client's schema** (13c), not git. It is covered by that client's backup, export and erase.
15. **Pack and extension code runs in a Lambda function with no network, one call per run** (13d, the 26 Nov decision kept). **A warm sandbox serves one client only** (13e): its key includes the client. **Accepted wait** (13f): +100 ms on a warm tool call, about 1.5 s after a quiet period, 5 s for an automation's first step. No provisioned concurrency. The spike still measures these figures as its pass mark. **Network** (13g): one path only, back to the host process that invoked it, with a token good for that run alone; every deploy checks this from inside the function.
16. **Losing the Sydney region is an accepted risk** (13h). Backups stay in Sydney only.
17. **Connections run in a separate small process on the box** (13i), the only one that decrypts and holds provider credentials. Gatekeepers become modules in it, not Workers. Web and worker reach it with a local call.
18. **Live screens:** Postgres NOTIFY in the write's transaction. The notice names only the kind of record, and the screen refetches through operations (13j). Each process holds one LISTEN connection.
19. **The builder's checks run as a Fargate task per run** in a subnet with no route out: cents a run, about 30 s to start, torn down after.
20. **Mail from a client's own domain:** host mail (sign-in codes, confirmations, reminders) goes through SES. A client sends from its own domain by adding DKIM records, with `<client>.composableos.dev` as the default until then. This is part of the move. Sending from a person's Gmail or Microsoft 365 mailbox (one-to-one mail, replies to their inbox) is connection work after stage 73, not part of the move.
21. **Defaults confirmed:**
    - SES in Sydney, with production access requested
    - Bedrock models, through the Australian inference profile where a model has one, otherwise the US
    - The host image built by the public repo's release and published to GHCR, which the box pulls
    - `cos deploy` through SSM Run Command: no SSH, no open port
    - Tests in Node against a real Postgres; workerd and the Workers test pool are removed
    - Local development: Node and Postgres in Docker, with the sandbox in a child process
22. **Build order as proposed** (below).
23. **Code Mode is kept** and runs in the same Lambda sandbox as packs, with the script passed as data. Its per-user lock moves from a Durable Object to a Postgres lease. Its limits carry over.

## Open questions
- None. Set aside: offline sync (PowerSync); video; Gmail/Microsoft sending after stage 73.

## Build order (agreed)
1. **The host on Node** (stage 68, rewritten as a move): web and worker on Node, our Postgres queue and schedules, files on S3, the test suite on Node against a real Postgres. Workers code is deleted as each piece is replaced.
2. **The sandbox** (stage 69): the spike first, then the Lambda function, its one path back and the per-client key.
3. **The box and the deploy** (stage 70, rewritten): the tofu module in the private repo, one EC2 box, CloudFront, Postgres with wal-g, and `cos deploy` over SSM. Staging goes up here, and screen work is checked on it from then on.
4. **Mail and models** (stage 71): SES, Bedrock, pgvector.
5. **The assistant, connections and live screens** (stages 72–74).
6. **Live:** client domains on CloudFront, the gym reinstalled (slides and staff), then the Cloudflare code, the Workers and Neon removed.

## Next steps
- A new ADR, 'One target: AWS', amending ADRs 1100, 1101 and 1180, and others where they name Cloudflare.
- Stages 68–74 rewritten as one move, and a new stage for the cut-over and the removal of Cloudflare.
- `docs/architecture.md` and `CONTEXT.md` brought in line. The site (SITE.md) changes once something is built.
