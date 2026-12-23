# Stage 70: Deploying to AWS

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md)
(Deployment; the fleet, the registry and hostnames), ADRs
[1310](../adr/1310-one-target-aws.md) (the decisions this stage builds),
[1101](../adr/1101-postgres-the-only-database.md), [1180](../adr/1180-products-in-repositories-of-their-own.md),
[0162](../adr/0162-release-verification.md), [0163](../adr/0163-deploy-engine-over-the-cloudflare-api.md),
[0164](../adr/0164-update-procedure-preflight-and-rollback.md),
[0613](../adr/0613-the-registry-and-the-clients-environment.md),
[0618](../adr/0618-the-operators-commands-for-a-host-of-many-clients.md),
[0619](../adr/0619-hostnames-and-cos-front.md) and [1092](../adr/1092-the-checks-sandbox.md); stages
[66](66-one-host-many-clients.md), [67](67-postgres.md), [68](68-host-on-node.md),
[69](69-lambda-sandbox.md), [71](71-models-vectors-mail-on-aws.md),
[92](92-products-in-their-own-repositories.md) and [97](97-live-on-aws.md);
`scripts/release/build-release.ts`, `push-checks-image.ts`, `packages/release/src` (`deploy.ts`,
`fleet.ts`, `update.ts`, `preflight.ts`, `attestation.ts`, `cloudflare.ts`),
`packages/create-composable-os/src/main.ts`, `product-repo.ts`, `postgres-deployment.ts` and
`fleet/`, `apps/operator`, `apps/front`, `apps/checks`, `.github/workflows/release.yml`,
`install-test.yml` and `fleet-operate.yml`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40). The owner's answers: plain Docker driven by SSM
(decision 34) and CloudFront tenants for client domains (decision 35).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)). AWS is the only target. The
> proposal of 2026-11-26 put a second release beside the Workers one, an OpenTofu module in
> `infra/aws` in this repository, and the host on ECS Fargate with RDS Multi-AZ, a load balancer
> and a NAT gateway (about US$150 to US$250 a month for live alone). The owner chose instead one
> EC2 box for staging and live with Postgres on it, CloudFront in front, about US$30 a month for
> both, and the OpenTofu kept only in the private product repository. The four questions of the
> first proposal are answered by ADR 1310 and removed (see "Questions answered by ADR 1310").
> The owner's answers later the same day (ADR 1310 decisions 26 to 33) settle two questions of
> this revision: the builder's checks run as a Lambda function, built in stage 69 (decision 26),
> and the box starts as a t4g.small (decision 31).

## Goal

A product repository puts its fleet on AWS. Its own OpenTofu creates one box and what surrounds
it; `cos fleet install` and `cos fleet upgrade` (together "the deploy", `cos deploy` in ADR 1310)
put a release on that box, migrate every client's schema and restart the fleet's processes. This
repository publishes what the deploy needs (the host image, the sandbox function and `cos`) and
documents the contract the infrastructure meets. Staging goes up on AWS in this stage, and screen
work is checked on it from then on.

## What exists today (from the code, `main` at 2026-12-14)

- **A release is one tarball of Workers.** `scripts/release/build-release.ts` bundles every Worker
  as `wrangler deploy --dry-run` would upload it, adds cos-app's static assets, the Postgres
  migrations (`packages/db/postgres`), the client kit and `manifest.json`, and writes a
  byte-reproducible `tar.gz`, the manifest beside it and `SHA256SUMS`. `release.yml` builds it
  twice, compares the hashes, attests provenance, drafts the release, runs `install-test.yml` and
  publishes. A product repository builds its own release the same way with `cos release build`
  (stage 92 step 3, `product-repo.ts`); every manifest names `platform: { version, commit }` and its
  host definition, and `--checksums-only` serves a private repository (ADR 1180 decision 10).
- **The only container image is the builder's checks** (`apps/checks/Dockerfile`), pushed to the
  Cloudflare account's registry by `scripts/release/push-checks-image.ts` and run as a Cloudflare
  Container (ADR 1092). The host itself has no image.
- **The deploy engine talks to the Cloudflare REST API** (`packages/release/src`: `cloudflare.ts`
  1,370 lines, `deploy.ts` 1,080, `fleet.ts` 557, `update.ts` 329). It finds or makes each resource
  by name, uploads the Workers, binds a fleet's registry, buckets, keys and Hyperdrive
  (`fleet.ts`), and on an update pauses, migrates, switches every Worker and smoke checks
  `/api/health`. Every step looks before it changes, so a re-run converges.
- **A fleet's database is Neon, reached through Hyperdrive** (stage 67). `cos` takes the
  connection string as a secret input (`COS_FLEET_DATABASE_URL`, `postgres-deployment.ts`) and
  finds the deployment by its Hyperdrive configuration. Backups are Neon's branches; an upgrade asks
  the person to confirm one was taken.
- **`cos` reaches a fleet's clients through the operator's Worker** (`apps/operator`, ADR 0618):
  `cos client add`, `export`, `import`, `remove`, `hostname add`, `secret set`, `sender add` and
  the rest send a signed request to it, and it alone writes the registry.
- **Hostnames** (ADR 0619): a client's staff, desk and callback hostnames on the fleet's domain are
  Workers Custom Domains on cos-app; a client's own domain is a Cloudflare for SaaS custom hostname,
  proved by its CNAME and its `_cos-client` TXT record, and routed to cos-front (`apps/front`), which
  looks the hostname up exactly, removes every header that could name a client and hands the
  request to the client's web target.
- **The fleet is operated from this repository** (`fleet-operate.yml`, `fleet-staging-check.yml`),
  in the `fleet` and `fleet-live` environments, with the fleet's Cloudflare token and Neon
  connection string as their secrets. Stage 92 step 5 (the private repository filled, with the
  fleet's host and workflows) is not built. Live is at `composableos.app`, staging at
  `staging.composableos.app`; staging's Workers are named with `-staging`.
- **The product definition** (`packages/product/src/index.ts`) has `location`, a Cloudflare
  location hint (ADR 0580). A host definition (`defineHost`) has names and a `resourcePrefix`, no
  region.
- **Not anywhere:** an image of the host, an AWS client, infrastructure code of any kind (there is
  no `infra/` directory), a deploy over SSM, a backup of our own.

## Decided by the owner

From ADR 1310 (2026-12-14), which replaces the table of 2026-11-26. The numbers are the ADR's.

| # | Decision |
| --- | --- |
| 1 | AWS is the only target. The platform is a Node host on a box with Postgres |
| 2 | The Cloudflare fleet is frozen at its current release; each pull request replaces a Workers piece and deletes the old one |
| 5 | The infrastructure code is OpenTofu, kept only in the private repository that holds the gym and trades products and the fleet. This repository publishes the host image, the sandbox function and `cos`. The SSM parameter `/<name>/deployment` is the contract between them |
| 6 | Only the host leaves Cloudflare now. A client's own domain is served by CloudFront with an ACM certificate for that domain |
| 9 | One AWS account holds staging and live, paid for and set up by the owner. Each fleet has its own name prefix, and with it its own network, database, bucket, tofu state key and IAM roles, each scoped to that prefix |
| 10 | Everything we store stays in Sydney (ap-southeast-2) |
| 11 | About US$30 a month for staging and live together: one EC2 box (t4g.small) runs both fleets as containers, a web, a worker and a connections process each; Postgres on the same box, one database per fleet, a schema per client; CloudFront in front through a VPC origin; the box's own public address for calls out, no NAT and no load balancer. RDS, Multi-AZ, a load balancer, NAT and Fargate are switches in the module, off by default |
| 12 | Accepted: a deploy restarts a container (a few seconds); if the box dies the fleets are down for minutes while a new one starts and restores; staging shares the box's CPU with live; losing the Sydney region is not covered |
| 13 | Postgres's write-ahead log archived to S3 continuously (wal-g), a base backup nightly, a plain `pg_dump` nightly kept 30 days; the bucket versioned and in Sydney only; a restore onto a fresh box is part of this stage's acceptance |
| 18 | Pack code, extension code and Code Mode scripts run in a Lambda function with no network, one call per run (stage 69) |
| 26 | The builder's checks run as a Lambda function built from the checks image, in subnets with no route out, not as a Fargate task (replacing decision 21's Fargate). Stage 69 builds it; this stage's module and deploy put it in the account |
| 24 | The host image is built by the release and published to GHCR; the box pulls it. `cos deploy` reaches the box through SSM Run Command: no SSH and no open port |
| 25 | Tests run in Node against a real Postgres; local development is Node and Postgres in Docker |
| 31 | The box starts as a t4g.small. Step 1 measures its memory; it moves up if needed |

## The design in one page

```
 release ─► GitHub Release: manifest · SHA256SUMS · sandbox function zip · client kit
        └─► GHCR: the host image, by digest (one image: web, worker, connections, operator)

 private repository ─► tofu apply ─► the module ─► /<name>/deployment (SSM parameter)
 private repository ─► cos fleet install | upgrade ─────┐
   1 verify the release; read /<name>/deployment          │ AWS API only (SSM, Lambda, S3)
   2 preflight                                            ▼
   3 SSM: pull the image by digest      ┌──────── ap-southeast-2, one account ────────────┐
   4 SSM: operator container: migrate   │ CloudFront (one per fleet, VPC origin)           │
   5 Lambda: publish the sandbox and     │   │ fleet's port only                            │
     the checks function                 │   │                                              │
   6 SSM: write the fleet's units,       │   ▼                                              │
        restart web, worker, connections │ the box (t4g.small, public address for calls out)│
   7 smoke check through CloudFront;     │  staging: web · worker · connections · Postgres  │
     the sandbox's no-network check      │  live:    web · worker · connections · Postgres  │
   8 write /<name>/release               │ S3: files and backups per fleet · Lambda sandbox │
                                         └──────────────────────────────────────────────────┘
```

- **The private repository's OpenTofu owns what exists:** network, box, CloudFront, buckets,
  function, roles, alarms, the backup units on the box.
- **`cos` owns what runs on it:** the image, the processes and their settings, the schemas, the
  clients, the sandbox function's code, the release recorded.
- **Nothing reaches the box from outside but CloudFront,** and CloudFront reaches only each fleet's
  web port. `cos` reaches it through the SSM API with the deployer's AWS credentials.

## The model

### What this repository publishes

- **The host image.** One image runs as `web`, `worker`, `connections` or `operator` by its command
  (stage 68 builds the processes; decision 17 the connections process). `linux/arm64` (the box is
  Graviton); `linux/amd64` as well, for local development on other machines. Built from the same
  commit as the rest of the release, with a pinned base image. It is pushed to GHCR and named in
  the manifest by digest; `cos` deploys only the digest a verified manifest names.
- **The sandbox function's package** (stage 69): a zip, named in the manifest by its SHA-256.
- **The checks image** (stage 69, ADR 1092), pushed to GHCR and named in the manifest by digest,
  `linux/arm64` only. Lambda takes images only from ECR in its own account, so the deploy copies
  it there (below).
- **`cos`** with the AWS engine (below), published to npm as today.
- **The manifest** gains `image` (registry, repository and digest for each architecture),
  `sandbox` (file and hash), `checks` (the checks image's digest), and `contract`, the lowest
  deployment contract number the release runs on. `SHA256SUMS` covers the manifest and the zip;
  the images are covered by their digests in the manifest. A public release keeps its provenance attestation; a private repository's release is
  checked by checksums only (ADR 1180 decision 10). No new trust path.
- **The contract** (below), as a document and a JSON Schema.

**Which repository builds the fleet's image.** The fleet's host has the gym and trades products
compiled in (`COS_PRODUCTS`, stage 92 Part A), which this repository never sees. So `cos release
build` builds the image as well as the release, and a product repository publishes its own: the
private repository's image goes to its own GHCR, as a private package, and the box pulls it with a
read-only token. This repository's `release.yml` builds and publishes the fixture host's image the
same way, so the build is tested where it is written. This reads ADR 1310 decision 24 ("built by
this repository's release") as "built by the release tooling this repository publishes".

### The contract

`docs/deploying-to-aws.md` (new) describes what infrastructure a deploy needs, so the private
module can be written and checked without this repository holding one. It is versioned by a
contract number; the release's manifest names the lowest it runs on, and `cos` refuses a parameter
whose number is lower, naming the change to make. The same shape is published as
`deployment-contract.schema.json` in the release, so the private module's tests can check their
output against it.

- **The parameter `/<name>/deployment`** (SSM, standard tier, a JSON string), where `<name>` is the
  fleet's name prefix (`composable-staging`, `composable-live`). It holds: `contract`; `region`;
  the box's instance id; the fleet's web, connections and Postgres ports on the box; the fleet's
  files bucket and backup bucket; the sandbox function's name and the security group its runs use;
  the CloudFront distribution and its domain; the parameter path under which the fleet's secrets
  live (`/<name>/secret/…`); the GHCR repository and the parameter holding its read token; the log
  group; and the checks function's name and its ECR repository.
- **What the box must provide:** Docker; the SSM agent, with the box registered as a managed
  instance; a Postgres server for each fleet reachable from that fleet's containers on the port the
  parameter names, with an administrative role whose password is in `/<name>/secret/postgres`;
  `/srv/cos/<name>/`, owned by root, where `cos` writes the fleet's unit files and environment; and
  the way each fleet's containers get that fleet's AWS credentials (below). The containers
  themselves are `cos`'s: the module installs none.
- **What the deployer role must be allowed:** `ssm:SendCommand` on the box with the AWS-RunShellScript
  document, and reading the command's output; reading and writing `/<name>/*` parameters; Lambda
  `UpdateFunctionCode` and `PublishVersion` on the fleet's sandbox function; CloudFront distribution
  tenants (or distributions, step 1) under the fleet's prefix; pushing to the fleet's checks ECR
  repository, and `UpdateFunctionCode` and `PublishVersion` on the fleet's checks function.
  Nothing else.
- **What the host's processes are allowed,** through the fleet's role: the fleet's files bucket,
  invoking the fleet's sandbox function and checks function, the fleet's log group, and what
  stage 71 adds (SES, Bedrock). Never Secrets Manager, SSM or another fleet's anything.

### The shape the module builds (for the private repository)

What the contract asks for, at the owner's cost (decision 11). Built in the private repository;
listed here so the two stay one design.

| Part | What |
| --- | --- |
| Network | One VPC for the box, one zone. A public subnet for the box (its own address carries calls out: GHCR, SSM, AWS APIs, providers). An S3 gateway endpoint (free). Peered with it, stage 69's sandbox VPC: subnets with no route out and no VPC endpoint, for the sandbox function and the checks function, with DNS Firewall blocking every name |
| The box | One t4g.small, Amazon Linux 2023, gp3 root volume and a separate gp3 data volume for Postgres. Security group: inbound only from CloudFront's VPC origin, only on the fleets' web ports. Instance metadata v2 with a hop limit of 1, so a container cannot read the box's own credentials. EC2 auto recovery on |
| Postgres | A Postgres 17 server per fleet, as a container on the box, its data on the data volume, listening only on the fleet's container network. One database per fleet, a schema per client (ADR 1101 decision 2) |
| Backups | wal-g pushes each fleet's WAL to that fleet's backup bucket continuously and a base backup nightly; a nightly `pg_dump` of each fleet's database goes to the same bucket. Buckets versioned, encrypted, Sydney only; dumps expire after 30 days, base backups and WAL after 14 |
| Entry | A CloudFront distribution per fleet with a VPC origin to the box on that fleet's web port, HTTPS only, caching off for everything but the hashed static assets, a certificate for `*.<fleet domain>` and the apex. Client domains as below |
| Files | A bucket per fleet: no public access, encrypted, versioned, old versions removed after 30 days |
| Sandbox | Stage 69's function per fleet, in the subnet with no route out, with a security group whose one rule reaches the box's sandbox door, and a role that can only write its log |
| Checks | Stage 69's checks function per fleet (decision 26): built from the checks image in a private ECR repository per fleet, in the sandbox subnets with the sandbox's security group, its timeout the checks' five minutes plus a margin, a role that can only write its log. No VPC endpoint: Lambda pulls the image outside the network |
| Secrets | SSM SecureString parameters under `/<name>/secret/`, with AWS's own key. No customer-managed KMS key by default (US$1 a month each). The fleet's keys file (`cos fleet keys`) is one of them |
| Watching | A log group per fleet, kept 30 days. Alarms to one SNS topic by email: the box's status check, the data volume over 80 %, CloudFront 5xx rate, a base backup or a dump older than 26 hours |
| Access | Per fleet: a deployer role (the contract's list, usable by the private repository's workflows through GitHub's OIDC) and a host role. The box's own role: SSM, pulling the token parameter, assuming each fleet's host role. Nothing else |
| Switches, off | `rds`, `multi_az`, `load_balancer`, `nat`, `fargate_host` (decision 11). Turning one on changes the parameter and needs no code change |
| State | An S3 bucket, versioned and encrypted, one key per fleet, with OpenTofu's lock. The module generates no secret, so the state holds none |

**Each fleet's AWS credentials on a shared box.** The containers cannot reach the box's metadata
(the hop limit). A small unit on the box, installed by the module, assumes each fleet's host role
every 45 minutes and writes the credentials to `/srv/cos/<name>/aws/credentials.json` (0400, root);
`cos` mounts that file read-only into the fleet's containers and points the SDK at it through
`credential_process`. So staging's processes hold staging's role and nothing of live's. Root on the
box holds both: the box is one trust domain, and that is part of decision 12's accepted risk. ECS
on the same box would give each process its own role without this unit; the owner kept plain
Docker (decision 34).

### The deploy

The AWS engine is a new part of `packages/release`, used by `cos` only. It replaces
`cloudflare.ts`, `fleet.ts` and the Workers half of `deploy.ts` and `update.ts`, which are deleted
when it lands (decision 2): the frozen Cloudflare fleet keeps the CLI of its own release.

- **`cos fleet install`** on a box with no fleet: verify the release; read the parameter and check
  it against the contract; preflight; pull the image; run the operator container to create the
  fleet's database, its registry and the host's database roles; generate the master secret into
  `/<name>/secret/`; then as an upgrade from nothing.
- **`cos fleet upgrade`:**
  1. Verify the release and read `/<name>/deployment`.
  2. Preflight, as today (`preflight.ts`): a newer version, the extensions' contracts, the database
     not newer than the release, the required secrets set.
  3. SSM: `docker pull` the image by digest, logged in with the token the parameter names.
  4. SSM: run the operator container once (`docker run --rm … operator migrate`): the registry
     first, then each client's schema, each client's set in one transaction under that client's
     lock (stage 67). A failure rolls that client back, stops the deploy, and leaves the running
     processes as they were.
  5. Lambda: upload the sandbox zip and publish a version. Copy the checks image by digest from
     GHCR into the fleet's ECR repository, point the checks function at it and publish a version.
     The host is started with both version numbers in its settings, so old and new host code each
     call the functions they were built with; no alias is moved.
  6. SSM: write the fleet's unit files and environment file (0600) under `/srv/cos/<name>/`, from
     the release's process list and the secrets under `/<name>/secret/`, then restart `web`,
     `worker` and `connections`. The few seconds this takes is decision 12's accepted blip; the
     worker finishes its claimed jobs or lets their claims lapse (stage 68), so no job is lost.
  7. Smoke check `/api/health` through the fleet's CloudFront domain, and run the sandbox's
     boundary check from inside the function (decision 18).
  8. Write `/<name>/release`: version, image digest, sandbox version, the last runs.
  A re-run converges: each step looks before it changes. Every SSM command's output is read back
  and shown with secrets redacted.
- **Migrations are additive unless marked breaking.** A lint refuses a drop, a rename or a tightened
  constraint without the mark, because a rollback runs the previous release on the newer schema.
  A release with a breaking migration stops the fleet's processes before it migrates, and the
  upgrade says so before it starts.
- **`cos fleet rollback`** restarts the previous release's image with its sandbox version. It does
  not rewind the database and refuses to cross a breaking migration. Rewinding data is a restore,
  a person's decision.
- **`cos fleet status`** reads the parameter, `/<name>/release`, each container's state (through
  SSM), the last base backup and dump times from the backup bucket, and the health check.
- **The client commands** (`cos client add`, `list`, `hostname`, `setting`, `secret set`,
  `sender add`, `export`, `import`, `remove`, `pause`, `preview`) run the operator container through
  SSM in place of the operator's Worker; what each does is unchanged (ADR 0618). `apps/operator`
  is deleted. Only the operator container writes the registry; the host's database role can read it
  and write nothing in it.
- **Where the deploy runs:** the private repository's workflows, in its `fleet` and `fleet-live`
  environments (the owner a required reviewer on both), with AWS credentials from GitHub's OIDC in
  place of the Cloudflare token and the Neon connection string. A person can run the same commands
  from a machine with the deployer role. This repository's `fleet-operate.yml` and
  `fleet-staging-check.yml` move there with stage 92 step 5 and are not ported here.
- **The region and the name** are written once, in the host definition: `defineHost` gains
  `aws: { region }` (default `ap-southeast-2`); the name prefix is the host's id and the
  environment (`composable-staging`, `composable-live`). `location` (ADR 0580) is removed from the
  product definition. No account id is written anywhere: `cos` uses the standard AWS credential
  chain.

### Client domains

- **The fleet's own hostnames** (a client's staff, desk and callback hostnames, the builder's
  preview) are under the fleet's domain and reach its distribution through one wildcard record and
  one wildcard certificate. DNS stays on Cloudflare (decision 6), so the record is DNS only, not
  proxied.
- **A client's own domain** gets its own certificate: `cos client hostname add` creates a
  CloudFront distribution tenant on the fleet's multi-tenant distribution with a CloudFront-managed
  certificate for that one name, and prints the two records the client adds (the certificate's
  validation and the CNAME), with the `_cos-client` TXT record as today. The registry marks the
  hostname verified only when the certificate is issued and the TXT record names the client
  (ADR 0619). If step 1 finds tenants unfit, the same command creates a distribution per client
  domain with an ACM certificate in `us-east-1`, which CloudFront requires; the certificate holds a
  name, not data.
- **cos-front's rules move into the web process:** a request whose hostname is a client's own
  domain is looked up exactly in the registry, stripped of every header that could name a client,
  and handed to the client's web target with the client fixed from the registry. The three rules
  that keep clients apart on the fleet's domain (client code only on a client's own domain, exact
  same-origin writes, `__Host-` cookies) are unchanged. `apps/front` is deleted.
- **This stage builds the mechanism; stage 97 moves the gym's staff domain** onto it, at the
  cut-over.

### The client's web app on AWS

A client's own web app is a published screen version served by the host (ADR 1101 decision 6,
stage 75), not a Worker. On AWS the web process serves it at the client's own domain, through that
domain's CloudFront tenant and the front rules above. Nothing of a client's runs outside the box
and the sandbox. `templates/client/apps/web`'s Worker goes with stage 97.

### Backups and restore

- **Continuous:** wal-g archives each fleet's WAL to its backup bucket within a minute
  (`archive_timeout` 60 s), with a base backup nightly; a restore can name any minute in the last
  14 days.
- **Nightly dumps:** a `pg_dump` of each fleet's database, kept 30 days: a copy readable without
  wal-g, and the source for restoring one client's schema by hand (the procedure is documented).
- **A restore** rewinds a whole fleet's database. It is the owner's decision, run by a person
  following the private repository's runbook: a fresh box from the module (or the same box), the
  fleet's Postgres restored by wal-g to the minute named, `cos fleet upgrade` to the release
  recorded, the health check.
- **The drill** (acceptance 7): the staging fleet restored onto a fresh box from its backups, timed,
  every client's schema version and row counts compared with the source at that minute. The time it
  takes is written in the runbook as the fleet's restore time.

### Logs and residency

- **The host's request log** holds method, route pattern, status, duration, client id and request
  id, never an address, a query string or a body. Postgres logs no statement parameters.
  CloudFront's access logs are off.
- **Where data is at rest:** the box's volumes and their snapshots, if any; the files and backup
  buckets; CloudWatch Logs; SSM parameters; Lambda (code only); the state bucket (no personal data).
  All in `ap-southeast-2`. CloudFront caches only hashed static assets. Certificates and DNS hold
  names. Model calls and outside providers may run elsewhere (decision 10; stage 71).

### Cost

Estimated in Sydney at on-demand prices, both fleets together; step 1 replaces the estimate with
the first month's bill.

| Item | US$ a month |
| --- | --- |
| t4g.small | about 15.50 |
| gp3 volumes (root 20 GB, data 30 GB) | about 4.80 |
| The box's public IPv4 address | 3.65 |
| S3: files, backups, dumps, state | about 1 to 2 |
| CloudWatch Logs and alarms | about 2 to 3 |
| ECR: the checks image, a few versions kept | under 0.50 |
| CloudFront, Lambda, SSM | within their free allowances at today's use |
| **Total** | **about 27 to 29** |

Memory is the tight part: 2 GB for six Node processes and two Postgres servers. The box starts as a
t4g.small (decision 31). Step 1 measures its memory; if it does not fit, the next size
(t4g.medium, 4 GB) adds about US$15, and step 1 records the move.

### CI

- **In this repository, no AWS account:** the image is built twice and its digest compared where
  the build allows; the AWS engine is tested against a fake of the SSM, Lambda and CloudFront APIs,
  as the Cloudflare engine is tested today; and an **install test on a box in CI** runs the image
  with Docker and Postgres on the runner: install N, the Playwright smoke, a failing migration that
  leaves N running and the data untouched, upgrade to N+1, rollback. The sandbox is the local one
  (decision 25). `install-test.yml`'s Cloudflare account test is replaced by it.
- **In the private repository,** against the AWS staging fleet: the staging check, ported from
  `fleet-staging-check.yml`, runs on each release before live is offered it.

## Questions answered by ADR 1310

The first proposal's four questions, and where each is settled:

1. **Whose account:** one account, the owner's, holding staging and live (decision 9).
2. **Losing the region:** accepted; backups stay in Sydney only (decisions 12 and 13).
3. **A client's web app on AWS:** served by the host as a published screen version, at the client's
   own domain through CloudFront ("The client's web app on AWS" above).
4. **The cost floor:** about US$30 a month for both fleets (decision 11; "Cost" above).

Two questions of this revision, answered on 2026-12-14:

5. **The builder's checks, Fargate or Lambda:** a Lambda function built from the checks image,
   with no route out (decision 26). Stage 69 step 8 builds it; this stage puts it in the module
   and the deploy. No ECR VPC endpoints are needed.
6. **The box's size:** a t4g.small to start; step 1 measures its memory and it moves up if needed
   (decision 31).

## Out of scope

- A single-client install (`cos install`, `npm create composable-os`) and a client repository's
  `cos deploy` to an account of its own: with one target, both go with the Cloudflare engine, and
  stage 97 deletes them (decision 30). What a client repository's deploy does against a fleet is a
  later stage.
- The in-app self-updater. Settings shows the version; upgrades are `cos`.
- Mail, models and search by meaning (stage 71). Until it lands, staging sends no mail: staff sign
  in with a password or the first-admin token.
- The assistant, connections and live screens (stages 72 to 74). Video (decision 7).
- Moving a client or a fleet from Cloudflare: the gym is installed again (stage 97).
- More than one box, RDS, a load balancer, NAT, Fargate for the host: switches in the module, off.

## Acceptance criteria

1. A release carries the image (by digest), the sandbox zip and the manifest; `cos` refuses a
   manifest, zip or image that does not verify, and deploys the image only by its digest.
2. The contract document and its schema exist; `cos` refuses a parameter that does not match it or
   whose contract number is too low, naming what is missing.
3. In the private repository, `tofu apply` in the owner's account and then `cos fleet install` give
   a staging fleet at its domain that passes the Playwright smoke, with no step in the AWS console.
4. `tofu plan` straight after a deploy shows no change.
5. An upgrade completes with the fleet unavailable for under 15 seconds, measured by a loop of
   requests through CloudFront.
6. A migration made to fail for one of three clients leaves that client's schema as it was, the
   processes on the old release and the other two clients usable.
7. **The restore drill:** the staging fleet's database restored onto a fresh box to a named minute,
   with every client's schema version and row counts matching the source at that minute; the time
   is recorded. A nightly dump restores into an empty Postgres.
8. `cos fleet rollback` returns to the previous release and keeps a record written after the
   upgrade.
9. The box answers nothing from the internet but through CloudFront, and only on the fleets' web
   ports (checked from outside); there is no SSH key and port 22 is closed.
10. Staging's processes cannot read live's bucket, invoke live's sandbox function or connect to
    live's Postgres (tested by trying); the host's database role cannot write the registry.
11. `cos client add` makes a working client; `cos client hostname add` gives a client's own domain a
    certificate and serves it through the front rules; a session for one client is refused at
    another's hostname.
12. No secret value is in the state, the image, a unit file in the repository, a log or Postgres in
    the clear.
13. After the smoke journeys, the log group holds none of the seeded person's name, email or
    address.
14. The install test on a box in CI passes in this repository's CI.
15. The month's bill for both fleets is within US$35, or the owner has accepted the difference.
16. `docs/deploying.md`, `docs/deploying-to-aws.md`, `docs/architecture.md`, `CONTEXT.md` and the
    `start-client-app` skill say what is now true; `apps/marketing/SITE.md` is checked against it.

## Dependencies

- **Stage 68** (the host on Node: the processes, the queue in Postgres, files on S3) and **stage
  69** (the sandbox function).
- **Stage 92 step 5, re-aimed:** the private repository filled, with the fleet's host, its
  workflows and environments. Its first release goes on the AWS staging fleet this stage makes, not
  on the frozen Cloudflare one.
- **The owner:** the AWS account, its first administrator, the GitHub OIDC trust, the private
  repository's environments, and the DNS records on Cloudflare for the staging domain.

## Migrations and numbers

No host migration. The registry's schema is unchanged; the host's database roles are made by the
operator container, not by a migration. The first build step claims a block for its ADRs in
[`docs/parallel-work.md`](../parallel-work.md).

## Suggested build order

Steps marked "private" are done in `Composable-OS/products`; their pull requests there are recorded
here.

1. **Spike in the owner's account** (private): the module's first cut by hand, the box with a
   placeholder image, a VPC origin to it, one SSM command, wal-g to S3. Record: memory with both
   fleets' processes, that a VPC origin reaches a box with its own public address, that CloudFront
   distribution tenants and their managed certificates work for one client domain, wal-g's
   archive lag, and the month's cost.
2. **The image and the sandbox package in the release:** the Dockerfile, `cos release build`
   building and pushing it, the manifest's `image`, `sandbox` and `contract`, `release.yml` for the
   fixture host.
3. **The contract:** `docs/deploying-to-aws.md`, the schema, the parameter's reader in `cos`.
4. **The AWS engine:** locate, preflight, pull, migrate, sandbox version, units, restart, smoke,
   record; `cos fleet install` and `upgrade` against fakes; the install test on a box in CI; the
   Cloudflare engine, `apps/operator` and the Cloudflare install test deleted.
5. **The client commands over SSM;** rollback, status; additive and breaking migrations and the
   lint.
   (2026-12-15: `cos client add` and `remove` also create and delete the client's own sandbox
   function, its role and log group; stage 69 decision 13, issue #920.)
6. **The module, complete** (private): every part of the table above, its tests against the schema,
   the credentials unit, the backup units, alarms. Staging goes up: acceptance 3, 4, 5, 9, 10.
7. **Client domains:** the tenant per domain, `cos client hostname add`, the front rules in the web
   process, `apps/front` deleted.
8. **Moved to stage 69 step 8.** The builder's checks are built there as a Lambda function
   (decision 26), with `cos-checks` and its container deleted. This stage keeps only the checks
   function in the module (step 6) and in the deploy (step 4).
9. **Backups and the restore drill** (private): the runbook, the drill on staging, its time
   recorded.
10. **Docs, the skill and the site.**

Steps 2 and 3 can run side by side; 6 after 1 and 3; 7 after 4.

## Decided by this spec, open to override

- **No module in this repository and no `cos infra init`.** A root module written by `cos` would be
  infrastructure code in the public repository by another name. This repository ships the contract
  document and its schema instead; the private repository writes the module and tests it against
  the schema.
- **A product repository builds and publishes its own image** with `cos release build`; this
  repository publishes the fixture host's.
- **A Postgres server per fleet on the box,** not two databases in one server: wal-g archives a
  whole server, so one server would make every restore of live rewind staging too, and decision 9
  gives each fleet its own database.
- **`cos` writes the processes' units on the box at each deploy;** the module installs Docker,
  Postgres, the backup units and the credentials unit, and nothing of the host. The release decides
  what processes it runs.
- **The sandbox is called by version number, not through an alias,** so a rollback is one restart.
- **Plain Docker on the box, driven by SSM Run Command,** not ECS (ADR 1310 decision 34,
  the owner, 2026-12-14): fewer moving parts on one box; the credentials unit stays.
- **Client domains are tenants** on the fleet's multi-tenant distribution (ADR 1310 decision 35,
  the owner, 2026-12-14); a distribution per domain only if step 1 finds tenants unfit.
- **`cos` creates a client domain's CloudFront tenant,** as it creates the Cloudflare for SaaS
  hostname today; a client's domain is client data, not infrastructure in the module.
- **SSM SecureString for secrets, with AWS's own key;** no Secrets Manager or customer KMS key by
  default, for cost.
- **The restore drill is a runbook, not a command.** `cos fleet status` shows the last backup times.
- **Base backups and WAL kept 14 days,** dumps 30 days.

## Status

Spec agreed (2026-12-14). Each build step changes its own
line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — commit d5efc8ae0 — Spike in the owner's account (private)
  Run 2026-12-15, in part (`docs/research/box-spike.md`): it answered the VPC origin to a box with
  its own public address (works, one per fleet on one instance), wal-g's archive lag (0.5 s after a
  switch, under 60 s quiet), isolation on the shared box, one SSM command deploying both fleets
  (43 s) and the month's cost (about US$25 on a t4g.small). Not answered: memory with both fleets
  (the placeholders did not hold their size; measured again with the real image after step 2) and
  a CloudFront distribution tenant for a client domain (no domain given). The step stays "not
  built" until both are.
  2026-12-15, the rest, on staging: **a client domain as a tenant works**, with two changes to
  the engine. CloudFront refuses to make a tenant with a CloudFront-validated certificate until
  the domain's CNAME points at the connection group's routing endpoint ("Could not verify Domain
  Name ownership"), so `hostname add` now records the hostname and prints its records, and
  `verify` makes the tenant once the CNAME is in place. CloudFront then issued the certificate
  within minutes, but served the domain only once the tenant named it (a handshake failure until
  then), so `verify` now puts the issued certificate on the tenant. A throwaway name on
  `composableos.dev` answered `/api/health` and `/sign-in` through its own certificate 30 s after.
  **Memory with the real image:** one fleet with one client idle takes about 780 MiB of the
  t4g.small's 1.8 GiB (web 157, worker 147, connections 133, Postgres 208 MiB), so two fleets
  take about 1.45 GiB; the box now has 2 GiB of swap (the module, swappiness 10). Measure again
  under the gym's real use.

- **Step 2** — built — commit e7ec2fa52 — The image and the sandbox package in the release. `apps/app/Dockerfile` (Node 24 slim by digest, no RUN step, the built app copied in, `USER node`) and `node/cos.mjs` (roles web, worker, connections, all, and `operator <command>`); the operator process (`apps/app/src/node/operator.ts`: prepare, preflight, migrate, clients, op, over a pool, the operator Worker's code) with its tests on a real Postgres; `scripts/release/build-image.ts` (docker buildx for linux/arm64, `rewrite-timestamp` and the commit's time, so two builds give one digest; pushed only with `--push`, else an OCI layout); the manifest's `image`, `sandbox`, `checks` and `contract` fields, checked by `deployableProblems`; the sandbox package found where a workspace package declares `"cos": { "sandboxPackage": … }` (stage 69's seam), carried in the bundle as `sandbox/sandbox.zip` and verified by size and hash; `cos release build --image … [--push-image]` in a product repository; release.yml's `host-image` job (the fixture host's image to GHCR, a second unpushed build compared). Also: the AWS client reads a `credential_process` file (COS_AWS_CREDENTIALS_FILE) and re-reads it before expiry; `CloudFront-Viewer-Address` is read without its port. Deviations: (1) the sandbox zip travels inside the release's tarball, not as a separate asset; (2) the app is built outside Docker and copied in (a product repository's files are outside the image's context); (3) the web process measured about 200 MiB idle, one container; the two-fleet memory measure is still step 1's.

- **Step 3** — built — commit b6ecb5d1a — The contract: the document, the schema, the parameter's reader. `docs/deploying-to-aws.md` (contract 1: the parameter's fields, the fixed places, the box, the deployer's and the host's permissions, what `cos` says when it is wrong); `packages/release/src/deployment-contract.ts`: the contract in zod, `parseDeployment` and `readDeployment` (every problem listed at once, each naming the field; a number lower than the release's lowest lists the change for each number between; a newer number's extra fields ignored, an unknown field refused up to the number known; the secrets path and token under `/<name>/`, the ports apart, the buckets apart, the region the one read in), `ssmParameterSource` (GetParameter signed with `@composable-os/aws`, no SDK) and the fixed names (`/<name>/release`, `/srv/cos/<name>/`, the credentials file, `/<name>/secret/postgres`); `packages/release/deployment-contract.schema.json`, generated from it (`pnpm --filter @composable-os/release contract-schema`, a test holds them equal) and written into each release by `build-release.ts`, listed in `SHA256SUMS` and once in a merged release (`merge.ts` refuses two parts whose copies differ). Built before step 1 is complete: the spike's answers it needed (VPC origin, one SSM command, the hop limit) are in. Deviations: (1) the spec's "connections port" is not in the parameter: stage 73 runs the connections process on a Unix socket in a volume `cos` makes, with no port; (2) added what the spec's list leaves out and `cos` needs: the box's private address and the web and worker processes' sandbox door ports (stage 69: the module opens them to the sandbox security group, and a run is told its door's address); (3) the checks ECR repository is named without its registry, so no account id is written; (4) contract 1 describes the shape with every switch off; a switch that changes what `cos` does adds its fields under a later number; (5) the release's manifest `contract` field is step 2's: `readDeployment` takes the lowest number as `lowest`, and step 4 passes the manifest's.

- **Step 4** — in progress — branch `aws/70-engine` — The AWS engine; the install test on a box in CI; the Cloudflare engine and the operator's Worker deleted
  Built (commits 2604cca34, 97d86be4d): contract 2, aligned with the module (2026-12-15): one sandbox function per client (`sandbox.functionPrefix`, `subnetIds`, `roleArn`), `cloudfront.fleet` and `cloudfront.clients`, the image in the fleet's ECR repository, no token; it changes contract 1's fields once, before any fleet ran on it. `packages/release/src/aws/`: locate, preflight (the record, the secrets by name, the box, the operator's preflight), the image copied to ECR and pulled by digest, the settings written on the box (secrets read there, never in a command), every client's sandbox function given the package and published (the network always sent with a configuration change), the checks image and function, migrate (one client's failure named, the others go on), units and restart on `cos-<name>` as uid 1000 with `awslogs`, the smoke check through CloudFront on the callback hostname, `/<name>/release` with the one before; `cos fleet install` makes the fleet's secrets once and writes `/<name>/settings`. Nothing requires a payments setting (a test installs with none). The install test on a box (`scripts/box-install-test.mjs`, release.yml's smoke job), written, not yet run in CI. Left: deleting the Cloudflare fleet engine, `apps/operator` and the Cloudflare install test (the Cloudflare commands take `--cloudflare` meanwhile: `cos client`, fleet-operate and the staging check still use them until step 5); a run of the box test in CI; an upgrade N to N+1 with a migration in that test (it upgrades `--again`).
  2026-12-15 (branch `aws/70-clients`, commit 39e2979fb): the Cloudflare fleet path deleted. `cos fleet` and `cos client` are AWS only (no `--cloudflare`, no `cos fleet keys`); `apps/operator`, the Cloudflare fleet engine in `create-composable-os` (update, forced failure, gatekeepers, the operator's stream and client), `fleet-operate.yml`, `fleet-staging-check.yml` and their scripts and tests are gone; the release reads the wrangler version from `apps/checks`. Left: a run of the box test in CI and its upgrade with a migration. Deviations: (1) `install-test.yml`, the single-client Cloudflare install test, stays: it tests `cos deploy` of one client's own host on Workers, which is not the fleet engine; (2) `packages/release` keeps its Cloudflare fleet branches (`fleet.ts`, `deploy.ts`, `provision.ts`, `install.ts`, `postgres.ts`) for now: they sit inside the single-client Workers deploy that `cos deploy` still runs, and nothing reaches the fleet part; they go with that deploy.
  2026-12-23: the box test passed in CI for the first time (run 51306099125: install, then `fleet upgrade --again`). It runs by hand on any branch with no release and no AWS account (Actions → Install test on a box): the images and the bundle are built on the runner and pushed to a registry there in GHCR's place. Trying it (run 51304020909) found that the test could not have passed in a release: it started `cos` with `spawnSync`, which stopped the fake AWS in the same process from answering. In GitHub Actions a missing prerequisite now fails it, where it was a skip. Still left: an upgrade N to N+1 with a migration.

- **Step 5** — built — commit 79c2c8a85; commit cc86c8b6c; commit fe08f6b40; commit 40ea75274; commit d52d9b697 — The client commands over SSM; rollback, status; additive and breaking migrations
  The operator process in the host image serves the client commands on the box: each registry statement goes through one SSM command to `<name>-operator-session` (a container started by the first call, a Unix socket, gone after 60 s idle), answers packed with zlib on a `COS-RESULT-Z` line; migrations travel as the marker `release` and the box reads its own release's files. `cos client add` (`--product`), `list`, `remove`, `setting`, `secret set`, `pause`, `resume`, `sender add|verify|remove`, `hostname add|verify|remove` on AWS (`withAwsContext`: the fleet opened, the running release verified, the registry over SSM). `add` makes the client's sandbox function `<functionPrefix>-<client>` from the release's `sandbox/sandbox.zip` (nodejs24.x, `index.handler`, arm64, 1024 MB, the sandbox role, always the VPC config), its log group `/aws/lambda/<fn>` kept 30 days, publishes a version, records it in `/<name>/release` and rewrites `COS_SANDBOX_VERSIONS` (worker and web restart); `remove` deletes the function and the log group. `apps/sandbox`'s build zips `dist/function` deterministically into `dist/sandbox.zip` and declares it (`cos.sandboxPackage`), so a release carries it. `cos fleet rollback` (asks for the fleet's name, or `--yes`) restarts the release before with its sandbox versions and refuses across a breaking migration; `cos fleet status` lists the release, the units, each client's sandbox version and the newest backup. A migration with the line `-- cos: breaking` stops the processes before it runs, and the release record names it; `scripts/check-migrations.mjs` (in `pnpm lint`) refuses a drop, a rename or a tightened constraint without that line from migration 1791 on. Contract 3 adds `mail: { domain } | null` (the fleet's mail domain); the release still deploys to contract 2 (`RELEASE_CONTRACT` 2), where `client add` says no sender is made. Exports go to the files bucket under `exports/`. Deviations: (1) one SSM command per registry statement, so `client add` takes minutes; batching is a later change; (2) `cos client export --out` and `cos client import` are refused on AWS (the file would sit on the box); export to the bucket works; (3) the sandbox function's memory and timeout (1024 MB, 300 s) are placeholders until stage 69's measure (the account caps Lambda at 3008 MB); (4) the box test does not yet add a client.

- **Step 6** — in progress — branch `aws-infra` — The module, complete (private, in `Composable-OS/products`); staging up on AWS
  2026-12-15: the module is written in `Composable-OS/products` (`infra/aws/`: `bootstrap`, the box
  stack, the fleet stack with `envs/staging` and `envs/live`, `modules/deployment-parameter`), with
  offline checks (`infra/aws/test/run.sh`: fmt, validate, `tofu test` with mock providers, the
  parameter against `deployment-contract.schema.json`, shellcheck, a scan for account ids and
  secrets). Applied: the state bucket and the box stack (the box up, its setup association
  succeeded). The fleet stacks wait on steps 2 and 4 (the image and the engine). Run from the
  owner's machine with his login, not the private repository's CI, so stage 92 step 5 does not
  hold it. Deviations: no SNS topic in us-east-1 (the organisation's policy refuses SNS there), so
  CloudFront's alarms carry no action; a backup role per fleet apart from the host's; the box
  writes `/<name>/secret/postgres` once at first start; nothing about Stripe is required (the
  owner, 2026-12-15). Contract 2 (step 4) adds what decision 13 of stage 69 and the two
  CloudFront distributions need. Staging is up on AWS (2026-12-15): `cos fleet install --env
  staging` of a local trial release (0.1.99-beta.1, its image built on the owner's machine into a
  local registry and copied to the fleet's ECR by the engine) answers
  `https://callback.staging.composableos.app/api/health` through CloudFront; the Cloudflare
  staging fleet's `callback.staging` and `ghetto-admin.staging` custom domains were removed for it
  (stage 97, the owner's approval). Also refused by the organisation's policy: CloudWatch alarms in
  us-east-1, so the CloudFront alarm is off. Memory with one fleet idle (step 1's open question,
  in part): web, worker and connections about 143 MiB each, Postgres 50 MiB, 817 MiB used of the
  t4g.small's 1.8 GiB with no swap. Two fleets fit idle; measure again under load before live.
  2026-12-15, later: staging runs 0.1.99-beta.3 (the connections process no longer starts the
  sandbox it has no door for) with its first client, `gym` (`cos client add gym --product gym`: its
  schema, its sandbox function at version 1, its sender `gym.staging.composableos.dev` verified,
  `gym-admin` and `gym-preview` answering through the fleet distribution's wildcard). Acceptance 4:
  `tofu plan` of the box and the staging fleet shows no change (the DNS Firewall's wildcard is
  written `*.`, as AWS keeps it). Acceptance 5: `cos fleet upgrade --again` with a request loop
  through CloudFront every 0.25 s saw one gap of about 2.3 s (four 504s). Acceptance 9: no SSH key,
  metadata hop limit 1, ports 22, 80, 443, 5433, 8080 to 8092 and 9000 closed from outside; 8081
  open to the CloudFront origin's security group only, the doors to the sandbox's only.
  Acceptance 3 in part: `scripts/smoke-deployment.mjs` passes on `gym-admin.staging`; the
  Playwright sign-in journey waits for the gym's first account (the owner's link). Acceptance 10
  waits for the live fleet (stage 97).

- **Step 7** — built — commit fe08f6b40 — Client domains: tenants, `cos client hostname add`, the front rules in the web process
  `cos client hostname add <client> <domain>` on AWS makes a CloudFront distribution tenant on the clients distribution (`cloudfront.clients`), tagged with the fleet, its certificate CloudFront-managed (validated by CloudFront once the CNAME points at it), and prints the CNAME to the connection group's routing endpoint and the `_cos-client` TXT; `verify` marks it active once the tenant is enabled and its certificate issued; `remove` disables and deletes the tenant. A tenant of another fleet, or one AWS refuses to show, is refused. The tenant's id is kept where the Cloudflare custom hostname's was (`customHostnameId`). A fleet with `cloudfront.clients` null refuses client domains and says so. The front rules already ran in the web process (`apps/app/src/server/entry.ts`, `frontFetch` for `web` surfaces) and `apps/front` was already gone before this step. Deviations: (1) hostnames under the fleet's own domains need no tenant (the fleet distribution's wildcard serves them), so `attach` and `detach` of those do nothing; (2) built against the fake only: the first real tenant is the owner's to make on staging.

- **Step 8** — superseded — by stage 69 step 8 (ADR 1310 decision 26) — The builder's checks off Cloudflare Containers

- **Step 9** — built — commit aaf3ddf — Backups and the restore drill (private)
  In `Composable-OS/products` (branch `aws-infra`): `infra/aws/RESTORE.md` (restoring a fleet on its
  box, when the box is gone, one client's schema, the drill) and `infra/aws/scripts/restore.sh`
  (the backup role assumed, the fleet's Postgres image built, the newest base backup before the
  target fetched, the WAL replayed to it, promoted). Drilled 2026-12-15 on staging: a marker row
  before a named second and one 20 s after; a fresh t4g.small with the box's profile restored to the
  second in about 2 min 15 s from launch (34 s to answer SSM, 70 s to install Docker, 23 s for wal-g
  and the image, 4 s to fetch the base backup, 3 s to replay 1 h 12 min of WAL); all 327 tables'
  row counts matched the source, the marker held the first row only, `c_gym` at its 13th
  migration; the nightly dump restored into an empty Postgres with `pg_restore --exit-on-error`.
  The script, run again on the box itself, took 16 s. Deviation: the target is named to the second
  and rounded up past the last commit to keep (a target cut to the whole second stopped before a
  commit 0.29 s into it), so "a named minute" is "a named second".

- **Step 10** — built — commit 330c41bf4 — Docs, the skill and the site
  `docs/deploying-to-aws.md` is now the fleet's page, not only the contract: "A fleet on AWS" (the
  box: one t4g.small for both fleets, about 780 MiB a fleet idle, 2 GiB of swap; CloudFront in
  front; the sandbox; the commands `cos fleet install|upgrade|rollback|status|check` and `cos client
  add|remove|hostname|sender|export`), "Client domains" (the CNAME first, then `verify` makes the
  CloudFront tenant and puts the issued certificate on it) and "Backups and restore" (wal-g, base
  backups and WAL 14 days, dumps 30 days; the private repository's runbook; about 2¼ minutes onto a
  fresh box, 16 s on the box). `docs/deploying.md`: the banner says the fleet runs on AWS and the
  single-client Cloudflare install and `cos deploy` are going (stage 97 step 4); its many-clients
  section is rewritten for AWS, keeping what still holds (products and packs, settings, the first
  day without the workflow, mail on SES) and dropping the keys file, the operator's Worker,
  Cloudflare for SaaS, cos-front, Stream and `--backup-taken`. `docs/architecture.md` (On AWS: the
  box, the deploy, clients, the boundary, backups; the operator's commands; hostnames and the
  front rules; the Cloudflare engine marked going) and `CONTEXT.md` (Target, Box, Fleet deployment,
  Fleet backups, Fleet's domain, Client's own domain, Front rules; the Operator's Worker marked
  deleted) say the same; the docs site's glossary is regenerated. The `start-client-app` skill
  opens with the two paths: a client on the fleet (`cos client add`, `hostname add` and `verify`)
  and the Cloudflare `cos deploy`, going. The site's developer section no longer offers `cos
  deploy` or names Cloudflare (SITE.md row 9 says why); the site builds and its three checks pass
  on both pages. Deviations: (1) the AI section's claim that `cos fleet install --model-roles` sets
  every client's roles was not true on AWS and now says `cos fleet` sets none; (2) the Cloudflare
  single-client sections of `docs/deploying.md` (installing, updates, where data is stored) stay as
  written under the banner, for stage 97 step 4 to delete with the code; (3) the glossary
  regenerated here also carries stage 69 step 9's new terms.
