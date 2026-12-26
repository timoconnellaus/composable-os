# Deploying to AWS

How a host of many clients (a **fleet**) runs on AWS, and what its infrastructure must give `cos`
before `cos fleet install` or `cos fleet upgrade` can put a release on it
([stage 70](stages/70-deploy-to-aws.md), [ADR 1310](adr/1310-one-target-aws.md)). The
infrastructure itself is OpenTofu kept in the private product repository, with the fleet's
runbooks; this repository holds no module. This page and its schema are what that module is written
and tested against.

## A fleet on AWS

- **The box.** One EC2 t4g.small (Graviton, 2 GiB, about 1.8 GiB usable) in Sydney runs both
  fleets, staging and live, side by side. Each fleet is a web, a worker and a connections
  container of the host image and a Postgres 17 container of its own, on its own Docker network
  `cos-<name>`. With one client idle a fleet takes about 780 MiB, so two take about 1.45 GiB; the
  box has 2 GiB of swap (swappiness 10) for the peaks. It moves to the next size if the gym's real
  use needs it. No SSH key and no open port: `cos` reaches it only through SSM Run Command, and
  only CloudFront reaches each fleet's web port.
- **In front:** a CloudFront distribution per fleet for the fleet's own hostnames (one wildcard
  certificate), and a multi-tenant distribution whose tenants are clients' own domains (below).
  DNS stays on Cloudflare, as DNS only.
- **The sandbox:** each client's own Lambda function and the fleet's checks function, with no route
  out ([stage 69](stages/69-lambda-sandbox.md), [ADR 1315](adr/1315-pack-and-extension-code-in-lambda-as-built.md)).
- **Files and backups:** a files bucket and a backup bucket per fleet, in Sydney.
- **The commands**, each from a machine with the deployer role's keys in the environment
  (`eval "$(aws configure export-credentials --profile <profile> --format env)"`), or from the
  private repository's workflows through GitHub's OIDC:

  | Command | What it does |
  | --- | --- |
  | `cos fleet install --env <e> --domain <d> --callback-hostname <h>` | The fleet's first release on the box; its secrets made once |
  | `cos fleet upgrade --env <e> [--version x.y.z] [--again]` | A newer release ([What a deploy does](#what-a-deploy-does)) |
  | `cos fleet rollback --env <e>` | The release before restarted; the database is not rewound |
  | `cos fleet status --env <e>` | The release, the processes, each client's sandbox version, the root disk's free space, the newest backup |
  | `cos fleet check --env <e>` | The sandbox's boundary, proved from inside the functions ([below](#checking-the-sandboxs-boundary)) |
  | `cos client add <id> --product <p> --env <e>` | A client: its registry rows, its schema, its sandbox function, its sender |
  | `cos fleet product-domain list \| set <product> <domain> \| remove <domain>` | The domain a product's customers share ([Product domains](#product-domains)) |
  | `cos client remove <id> --env <e>` | Exported, then erased, with its sandbox function and its senders |
  | `cos client hostname add\|verify\|remove <id> <hostname>` | A hostname on the client's own domain or its product's, as a CloudFront tenant ([Client domains](#client-domains)) |
  | `cos client sender add\|verify\|remove <id> <domain>` | A sender domain of the client's own, as an SES identity |
  | `cos client export <id>` | The client's export, to `exports/` in the files bucket |

  `cos fleet --help` lists every flag. A fleet is installed as the hosted product: each command
  takes `--host composable`.

## The deployment contract

What the private repository's module tells `cos` it made, and what it must make.

- **The schema:** [`packages/release/deployment-contract.schema.json`](../packages/release/deployment-contract.schema.json)
  (JSON Schema 2020-12), published in every release as `deployment-contract.schema.json` and
  listed in its `SHA256SUMS`. The module's tests check the parameter they would write against the
  schema of the release they target.
- **The code:** `packages/release/src/deployment-contract.ts` (`readDeployment`,
  `parseDeployment`, `ssmParameterSource`). The schema file is generated from it
  (`pnpm --filter @composable-os/release contract-schema`), and a test fails when the two differ.

## The contract number

The contract is numbered, from 1. A release's manifest names the lowest number it runs on, and
`cos` refuses a parameter whose number is lower, listing each change the module must make to
reach it. A number only ever adds: a module that meets contract N meets every lower one, so a
parameter newer than `cos` knows is read and its extra fields ignored. Up to the number `cos`
knows, a field it does not know is refused as a mistake.

Contract 2 is the one exception: it changed fields of contract 1 before any fleet ran on it, when
the engine (step 4) and the module were aligned (2026-12-15). `cos` reads contract 2 or later only.

| Contract | What it asks of the module |
| --- | --- |
| 1 | The parameter, every field; the box, the roles and the fixed places below |
| 2 | `sandbox.functionName` becomes `sandbox.functionPrefix` (one function per client, [stage 69](stages/69-lambda-sandbox.md) decision 13) and gains `subnetIds` and `roleArn`; `cloudfront` splits into `fleet` and `clients`; `image` names the fleet's ECR repository, with no token. The containers run as uid and gid 1000, so the credentials file is group 1000's |
| 3 | `mail`: the fleet's mail domain (`{ "domain": … }`), or `null` for a fleet with no mail. With it, `cos client add` gives each client the sender `<client>.<mail domain>` ([stage 71](stages/71-models-vectors-mail-on-aws.md)) |

A release asks for contract 2 (`RELEASE_CONTRACT` in `deployment-contract.ts`), so a fleet whose
module still writes contract 2 deploys; on it `cos client add` makes no sender and says so.

## The parameter

`/<name>/deployment`: an SSM parameter, standard tier, type `String`, holding one JSON object.
`<name>` is the fleet's name prefix, the host's id and the environment (`composable-staging`,
`composable-live`). Every name of the fleet starts with it. No field holds a secret.

| Field | What |
| --- | --- |
| `contract` | The contract number the parameter meets |
| `region` | The fleet's region (`ap-southeast-2`). `cos` refuses a parameter naming another region than the one it read it in |
| `box.instanceId` | The box's EC2 instance id, which `cos` sends SSM commands to |
| `box.privateAddress` | The box's private IPv4 address, which the sandbox function's runs call the doors on |
| `ports.web` | The fleet's web port on the box: the only one CloudFront's VPC origin reaches |
| `ports.doors.web`, `ports.doors.worker` | The sandbox doors of the web and worker processes ([stage 69](stages/69-lambda-sandbox.md)): reachable only from the fleet's sandbox security group |
| `ports.postgres` | The fleet's Postgres server, reachable only from the fleet's container network |
| `buckets.files` | The fleet's files bucket |
| `buckets.backups` | The fleet's backup bucket: WAL, base backups, nightly dumps. Not the files bucket |
| `sandbox.functionPrefix` | What each client's sandbox function is named under: `<functionPrefix>-<client>`. Starts with `<name>` |
| `sandbox.securityGroupId` | The security group every sandbox function's runs use |
| `sandbox.subnetIds` | The sandbox subnets every sandbox function runs in. `cos` sends them, with the group, on every change of a function's configuration (the deployer's IAM condition) |
| `sandbox.roleArn` | The role every sandbox function runs as (the deployer may pass only this one) |
| `checks.functionName` | The fleet's checks function (stage 69 step 8) |
| `checks.repository` | The fleet's private ECR repository the checks image is copied into, by name only: the registry is the account's in the region, so no account id is written |
| `cloudfront.fleet.distributionId` | The fleet distribution: `<domain>` and `*.<domain>`, every hostname of the fleet's own (staff, desk, callback) |
| `cloudfront.fleet.domain` | The fleet distribution's own domain (`….cloudfront.net`). The deploy's smoke check goes through it, on the callback hostname |
| `cloudfront.clients` | The multi-tenant distribution client domains are tenants of (`distributionId`, and `connectionGroupId`, where a client domain's CNAME points); `null` when the fleet has none |
| `secrets.path` | Where the fleet's secrets live as SecureString parameters, under `/<name>/` (`/<name>/secret/`) |
| `image.repository` | The fleet's private ECR repository, by name: the deploy copies the release's host image into it by digest, and the box pulls it with its own role. No token is kept |
| `logGroup` | The fleet's CloudWatch log group |
| `mail` | Contract 3: `{ "domain": "<mail domain>" }`, the domain of the fleet's SES identity (staging `staging.composableos.dev`, live `composableos.dev`), or `null` |

Beyond the schema, `cos` checks that the four ports are four different ports, that the two
buckets are two buckets, that the two repositories are two repositories, that the sandbox
prefix starts with `<name>` and is 33 characters at most (a Lambda function's name is 64 at most,
and the longest client id is 30), and that `checks.functionName` is not under
`<functionPrefix>-`, where each client's sandbox function is named.

An example (every id made up):

```json
{
  "contract": 3,
  "region": "ap-southeast-2",
  "box": { "instanceId": "i-0123456789abcdef0", "privateAddress": "10.40.1.23" },
  "ports": { "web": 8081, "doors": { "web": 9081, "worker": 9082 }, "postgres": 5433 },
  "buckets": { "files": "composable-staging-files", "backups": "composable-staging-backups" },
  "sandbox": {
    "functionPrefix": "composable-staging-sandbox",
    "securityGroupId": "sg-0abc1234def567890",
    "subnetIds": ["subnet-0abc1234def567890", "subnet-0abc1234def567891"],
    "roleArn": "arn:aws:iam::111122223333:role/composable-staging-sandbox"
  },
  "checks": { "functionName": "composable-staging-checks", "repository": "composable-staging/checks" },
  "cloudfront": {
    "fleet": { "distributionId": "E2EXAMPLE1ABCD", "domain": "d1example.cloudfront.net" },
    "clients": { "distributionId": "E3EXAMPLE2ABCD", "connectionGroupId": "cg_2exampleabcd" }
  },
  "secrets": { "path": "/composable-staging/secret/" },
  "image": { "repository": "composable-staging/host" },
  "logGroup": "/composable-staging",
  "mail": { "domain": "staging.composableos.dev" }
}
```

## Fixed places

Not in the parameter, because they do not vary:

| Place | What |
| --- | --- |
| `/<name>/secret/postgres` | The password of the fleet's Postgres administrative role (SecureString), under `secrets.path` |
| `/<name>/secret/<NAME>` | The fleet's own secrets (`COS_ROOT_KEY`, `COS_SECRETS_PRIVATE_KEY`, `COS_BINDING_KEY`, `COS_PROPS_KEY`, `BETTER_AUTH_SECRET`, `CONNECTIONS_KEY`), made once by `cos fleet install` and never replaced. No payments setting: a fleet without Stripe keys installs and runs, and payments are not offered |
| `/<name>/settings` | Written by `cos fleet install`: the environment, the fleet's domain, the callback hostname and the public half of the secrets key. Not secret |
| `/<name>/release` | Written by `cos` after each deploy and each `cos client add` or `remove`: the release on the box (its image, each client's sandbox version, the checks version, the breaking migrations it applied) and the one before. The module does not manage it |
| `exports/` in `buckets.files` | Where `cos client export` writes a client's export. A lifecycle rule on that prefix (90 days) is the module's |
| `cos-<name>` | On the box: the fleet's Docker network. The module's Postgres is on it as `postgres`, on `ports.postgres`, published nowhere; the fleet's containers join it |
| `/srv/cos/<name>/` | On the box, owned by root: where `cos` writes the fleet's unit files and environment |
| `/srv/cos/<name>/aws/credentials.json` | On the box: the fleet's host-role credentials in `credential_process` form, kept fresh by the module's credentials unit and replaced by rename. The directory is 0750 and the file 0440, both root's and group 1000's: the containers run as uid and gid 1000 (the image's `node`), and `cos` mounts the directory read-only, never the file |

## What the box must provide

- Docker, and the SSM agent with the box registered as a managed instance.
- A Postgres server for each fleet, reachable from that fleet's containers on `ports.postgres`,
  with an administrative role whose password is in `/<name>/secret/postgres`.
- `/srv/cos/<name>/`, owned by root.
- The AWS CLI, `python3`, `curl` and systemd (Amazon Linux 2023 has them): `cos`'s scripts use them.
- The box's own role may read the fleet's secrets (`ssm:GetParametersByPath` on `/<name>/secret`
  and `ssm:GetParameter(s)` under it, decrypted), log in to ECR and pull from the fleet's image
  repository, and write the containers' log streams in the fleet's log group (Docker's `awslogs`
  driver runs as the box). A secret is read on the box by the step that writes the processes'
  environment, never sent in a command: SSM keeps a command's text.
- The credentials unit: it assumes each fleet's host role every 45 minutes and writes that fleet's
  credentials file. Containers cannot reach the instance metadata (hop limit 1).
- Inbound only from CloudFront's VPC origin on each fleet's `ports.web`, and from each fleet's
  sandbox security group on that fleet's doors. No SSH key; port 22 closed.

The containers are `cos`'s: the module installs none.

## What the module must provide at the edge

A rate-based rule on the web ACL of the fleet's CloudFront distributions, to stop a flood before it
reaches the box. It counts per client address over the routes the public reaches: the HTTP surface
(`/api/v1/`), sign-in (`/api/auth/`, `/api/customer-auth/`), and with the Forms pack `/f/` and
`/form`. Set it at
a flood level (300 requests in 10 seconds, then blocked for a minute), or it locks out a shared
network (a gym's wifi, a phone carrier's NAT) before the host would. The host keeps its own limits
per address and per caller in the web process (stage 68) and does not depend on the rule. It
replaces the Cloudflare rate limiting rule `cos` used to print for a zone, deleted in
[stage 71](stages/71-models-vectors-mail-on-aws.md).

## What the checks function must be

The fleet's checks function ([stage 69](stages/69-lambda-sandbox.md) step 8) runs the builder's
checks of a business's extension: the checks image, one invocation per check run. The host
invokes it as an event (`InvocationType: Event`) with the run's door and token alone; the function
reads the run's files from that door and posts its answer there, so it needs:

- the fleet's sandbox subnets and sandbox security group (no route out; egress only to the fleet's
  door ports on the box), as the sandbox functions have;
- `arm64`, a package type of `Image`, the image from `checks.repository` (`cos` points it at the
  release's image and publishes a version);
- a timeout above the checks' five minutes and the run's reads and posts: 7 minutes or more;
- memory of 3008 MB (the account's ceiling for a function; the tests run in Node vitest), and
  `/tmp` (ephemeral storage) of at least 1024 MB;
- no retry of a failed event (`MaximumRetryAttempts: 0`): a retried run would find its token
  ended and do nothing, but only after a cold start;
- a role that can write its log group and nothing else.

The function exits after each invocation, so no environment serves a second run.

## What the deployer role may do

Per fleet, and nothing else:

- `ssm:SendCommand` on the box with the `AWS-RunShellScript` document, and reading the command's
  output.
- Reading and writing the parameters under `/<name>/`.
- Lambda `GetFunction`, `UpdateFunctionCode` and `PublishVersion` on each client's sandbox
  function (`<functionPrefix>-*`) and the checks function; `CreateFunction` and
  `UpdateFunctionConfiguration` on a sandbox function only with the fleet's sandbox subnets and
  group, passing only `sandbox.roleArn`; `DeleteFunction` on a sandbox function.
- The log group `/aws/lambda/<functionPrefix>-*`: create, set its retention, tag, delete.
- CloudFront distribution tenants on `cloudfront.clients`, tagged with the fleet: create, read,
  update, delete; reading the connection group and a tenant's managed certificate.
- SES identities tagged with the fleet: create, read, set MAIL FROM, delete; reading the account
  (production access).
- Listing the backup bucket (`cos fleet status` names the newest backup).
- `ecr:GetAuthorizationToken`, and pushing to the fleet's image and checks repositories.

## What the host's processes may do

Through the fleet's host role: the fleet's files bucket; invoking the fleet's sandbox and checks
functions; the fleet's log group; and what [stage 71](stages/71-models-vectors-mail-on-aws.md) adds
(SES, Bedrock). Never Secrets Manager, SSM, or anything of another fleet.

## What a deploy does

`cos fleet install --env <e> --domain <d> --callback-hostname <h>` and `cos fleet upgrade --env
<e>` run the same steps, each on the box a script sent through SSM Run Command
(`packages/release/src/aws/`). Nothing on the box changes before the restart: a refusal before
it leaves the running release as it was.

1. **Locate:** `/<name>/deployment` at the release's contract; `/<name>/release` (install: none;
   upgrade: an older version, or `--again`).
2. **Preflight:** the fleet's secrets by name (install makes the missing ones), the box (Docker,
   the network `cos-<name>`, the credentials file and its group), then the operator's preflight
   over the database: a client whose schema is newer than the release, or whose extension speaks
   a contract the release does not, stops the deploy.
3. **Image:** the release's host image copied from GHCR into `image.repository` by digest, then
   pulled on the box by digest.
4. **Settings:** the processes' environment written beside the running one, the secrets read on
   the box.
5. **Sandbox:** each client's sandbox function given the release's package and published as a
   version (a client without a function yet is named; `cos client` makes it), and the checks
   function given the release's checks image. The release is started with those versions.
6. **Migrate:** the operator process (`docker run … operator migrate`): the fleet's database, the
   registry, each client's schema. One client's failure leaves its schema as it was and the
   others go on.
7. **Restart:** connections, worker and web restarted as systemd units (`cos-<name>-<process>`),
   each `docker run` of the image by digest on `cos-<name>`, its output to `logGroup` through
   `awslogs`; then the web process's health at this version, on the box.
8. **Smoke:** `https://<callback hostname>/api/health` through the fleet distribution. The deploy does not run
   `cos fleet check` yet: run it after.
9. **Record:** `/<name>/release`.
10. **Tidy:** the fleet's old host images removed from the box. Each release's image is pulled by
    digest and a root disk of 20 GB fills after some releases, so every image in the fleet's
    repository goes but this release's and the one before (a rollback restarts that one), and any
    image a unit on the box still names. Docker's build cache is pruned. It runs only after the
    record, so a deploy that stopped earlier leaves the images as they were; when it fails the
    deploy still succeeds, says so, and the next upgrade tries again.

The deployer's keys come from the environment (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_SESSION_TOKEN`: GitHub's OIDC action gives them, or `aws configure export-credentials
--format env` on a person's machine), the region from `--region`, `AWS_REGION` or
`ap-southeast-2`. A private image is read with `GITHUB_TOKEN` (or `COS_IMAGE_TOKEN`).

## Clients, rollback and status

The database listens only on the box's container network, so `cos client` never reaches it. Each
command opens the fleet (the parameter, `/<name>/release`, `/<name>/settings`), checks the
release it names, and sends the registry's statements through SSM to the operator process in the
host image, in a session container (`<name>-operator-session`, ended after a minute idle). A
client's migrations are the release's own files on the box.

- `cos client add <id> --env <e> --product <p> …`: the registry's rows, the client's schema,
  its sandbox function `<functionPrefix>-<id>` made from the release's `sandbox/sandbox.zip`
  (nodejs24.x, arm64, `sandbox.roleArn`, the sandbox subnets and group, its log group kept 30
  days), a version published and written into the processes' `COS_SANDBOX_VERSIONS` (worker and
  web restart), and with contract 3 the sender `<id>.<mail domain>`, verified.
- `cos client remove`: the function, its log group and the client's own SES identities deleted
  with the rest.
- `cos client sender add <id> <domain>`: an SES identity tagged with the fleet, its DKIM and MAIL
  FROM records printed; `verify` marks it verified once SES has seen them.
- `cos client hostname add|verify|remove`: a client's own domain, [below](#client-domains).
- `cos client export --out` and `cos client import` are refused: their files would sit on the
  box. `cos client export` writes to `exports/` in the files bucket.
- `cos fleet rollback --env <e>`: the release before restarted with its sandbox versions; the
  database is not rewound. Refused after a breaking migration.
- `cos fleet status --env <e>`: the release, the units, each client's sandbox version, whether a
  rollback is possible, the root disk's free space and the newest backup.
- `cos fleet check --env <e>`: the sandbox's boundary, below.

**Breaking migrations.** A migration that drops, renames or tightens carries the line
`-- cos: breaking` (`pnpm lint` refuses one without it, from migration 1791). A deploy that
applies one stops the processes before it migrates, so the old release never runs on the new
schema, and records it, so a rollback across it is refused. An additive migration runs while the
old release serves.

## Checking the sandbox's boundary

`cos fleet check --env <e> [--client <id>] [--no-conformance]` proves on a deployed fleet what
[stage 69](stages/69-lambda-sandbox.md) says of its sandbox (criteria 2, 3 and 10). Run it after
`cos fleet install`, after an upgrade, after `cos client add`, and after any change to the module's
network or roles. It reads and changes nothing, takes a minute or two, prints PASS, FAIL or SKIP
for each item and exits 1 when any item failed. It needs what `cos fleet status` needs: the
deployer's keys in the environment and `ssm:SendCommand` on the box.

One SSM command asks the fleet's worker process, inside its container (`docker exec <name>-worker
node /app/apps/app/node/cos.mjs boundary-check`, to a socket only that container reaches), to run
the check. The worker holds a door the functions may call and the host role's credentials, so:

- **From inside a client's sandbox function** (`--client`, or the first client with a function)
  **and from inside the checks function**, as runs the worker starts: a connection to a public
  address (1.1.1.1:443), a lookup of a public name (example.com), STS by name, STS signed with the
  function role's keys at an address the worker looked up, the box's public listener (its address
  from the instance metadata, read by the box's script), its web listener on the private address,
  the fleet's Postgres port and the other fleet's two doors must each not connect. A reset counts
  as a connection: a packet came back. The worker's door with no token, with an ended run's token
  and with a token no run holds must answer 401 or 403, and with the run's own token must answer.
- **From the host role's credentials:** a dry run (`InvocationType: DryRun`) of its own sandbox
  and checks functions at their published versions must be allowed; a dry run of the other fleet's
  must be refused, and so must `GetFunction`, `UpdateFunctionConfiguration` (with a revision that
  never matches) and `CreateFunction` (with a role of no account), each by Lambda itself
  (`AccessDeniedException` naming the Lambda action, not `iam:PassRole`). Nothing runs and nothing
  changes, whether allowed or not.
- **The conformance suite** (`apps/runner/src/conformance`) through the client's function, each
  case against the results recorded on Worker Loader (`--no-conformance` leaves it out).

The other fleet is the one of the other environment on the same box (`<host id>-live` for
staging). When it is not installed its items are skipped and the check says so. The probe is an
invocation only the host's role can make: no tenant's code invokes a function.

## Client domains

A client's staff, desk, preview and callback hostnames under the fleet's own domain need nothing
per client: the fleet distribution's wildcard record and certificate serve them all. A hostname on
the client's own domain (its web hostname, or `admin.` and `desk.` there) is a **tenant** of the
fleet's multi-tenant distribution (`cloudfront.clients`), tagged with the fleet, with a certificate
CloudFront issues for that one name. CloudFront makes such a tenant only for a domain that already
points at it, so the order is:

1. `cos client hostname add <id> <hostname> [--surface web|staff|desk] --env <e>` (or `cos client
   add … --staff-hostname admin.<its domain>`) records the hostname unverified and prints two
   records for the client's DNS: a CNAME from the hostname to the connection group's routing
   endpoint, and a TXT `_cos-client.<hostname>` naming the client (`cos-client=<env>:<id>`). If
   the CNAME is already in place it makes the tenant now; if not, it says the tenant waits for it.
2. The client adds both records at its DNS provider. The hostname must be a subdomain: a bare
   domain is refused, and the client redirects it in its own DNS.
3. `cos client hostname verify <id> <hostname> --env <e>` makes the tenant once the CNAME is in
   place. CloudFront validates and issues the certificate itself, usually within minutes. Run
   `verify` again: it puts the issued certificate on the tenant (CloudFront serves the name only
   then) and marks the hostname verified once the tenant is enabled, the certificate issued and the
   TXT names the client. A staff hostname then becomes the client's staff address, and only then
   can its first admin be named.
4. `cos client hostname remove` disables and deletes the tenant.

The web process answers a client's own domain with the front rules (`frontFetch`): the hostname
looked up exactly in the registry, every header that could name a client removed, the client fixed
from the registry. A tenant another fleet made, or one AWS will not show this fleet, is refused,
never taken over.

### Product domains

A product can have a domain of its own that its customers share (stage 133,
[ADR 1820](adr/1820-a-products-domain-shared-by-its-customers.md)). We hold its DNS. `cos fleet
product-domain set gym gymproduct.example` records it in the registry: from then on `cos client add
<id> --product gym` gives the client `<id>.gymproduct.example`, and with `--desk`
`<id>-desk.gymproduct.example`. Those are the only two names it can have there; its preview hostname
stays on the fleet's domain. Each is a tenant, added unverified and verified as above, with its two
records in our own DNS.

Nothing else goes under a product's domain: no web hostname, no other site of ours, and no name
there can be in any client's `API_ALLOWED_ORIGINS`. A change of domain is `set` with the new one,
`hostname add` and `verify` for each client, then `product-domain remove` of the old, refused while
a client is still on it. The steps for a live fleet are the
[second customer runbook](second-customer-runbook.md).

A fleet made before stage 133 gets the registry's table and rules in the `prepare` step of its next
upgrade, before the new processes start. Rolling back to an earlier release leaves them there,
unread: a client already verified on a product's domain is still served, by the older release's
rules for a client's own domain.

## Backups and restore

The module's backup units on the box write each fleet's backups to that fleet's backup bucket in
Sydney (versioned, encrypted):

- **Continuously,** wal-g archives the fleet's Postgres write-ahead log, within a minute of a write
  (`archive_timeout` 60 s), with a base backup nightly. Both are kept 14 days, so a restore can
  name any second in the last 14 days.
- **Nightly,** a `pg_dump` of the fleet's database, kept 30 days: readable without wal-g, and the
  source for restoring one client's schema by hand.

`cos fleet status` names the newest backup. A restore rewinds a whole fleet's database, every
client of it, and is the owner's decision. It is run by a person following the runbook in the
private repository (`RESTORE.md`, with its script): on the same box or a fresh one from the module,
the newest base backup before the moment named is fetched, the write-ahead log replayed to that
second, and the database promoted; then `cos fleet upgrade` to the release recorded (`--again`
when the box already runs it), and the health check. The runbook also covers a box that is gone and one client's schema from a dump.

**Measured** on staging (2026-12-15): onto a fresh t4g.small, about 2¼ minutes from launch to a
restored database (most of it the box starting and installing Docker), every table's row count
matching the source at the second named; on the box itself, 16 seconds. A nightly dump restores
into an empty Postgres.

## Where data is

The residency statement (ADR 1310 decision 10). **Everything the host stores stays in Sydney**
(`ap-southeast-2`): the box's volumes and their snapshots, the files and backup buckets, CloudWatch
Logs, SSM parameters, Lambda (code only) and the state bucket (no personal data). CloudFront caches
only hashed static assets. Certificates and DNS hold names. SES's suppression list holds addresses,
in Sydney. Bedrock is called with invocation logging off, so it keeps no prompt or reply.

**Outside services.** Each of these is on only when the condition beside it holds, and sees only
what the table says. The first four, being AI, are also off for a client whose AI is turned off, as a live
fleet's is unless the client says on ([ADR 1800](adr/1800-a-switch-that-turns-ai-off.md)):

| Service | On when | Where it runs | What passes through it |
| --- | --- | --- | --- |
| Amazon Bedrock, US profile | A role's model has no Australian profile and is not offered in Sydney. With the shipped defaults: every text role (Amazon Ergo 1.0) and `vision` (Amazon Nova Pro); `embed` stays in Sydney | The United States | The prompts and replies of each call; Bedrock keeps neither |
| OpenAI, Google AI Studio, OpenRouter, DeepSeek, Anthropic, an OpenAI-compatible endpoint | The operator set the provider's key for the client (`cos client secret set <id> AI_KEY_…`) | Where the provider runs it | The prompts and replies of the roles pointed at it |
| AssemblyAI | `AI_KEY_ASSEMBLYAI` is set: voice is on | The United States | The audio of a voice conversation and the words spoken back |
| TypeSafe (the judge) | `TYPESAFE_API_KEY` is set | The United States | The judge's questions, with the record content its placements send |
| Cloudflare Turnstile | The client's Turnstile keys are set: public forms are open | Cloudflare's network | A visitor's address and browser when they send a public form. It keeps no record |
| Cloudflare Stream | Video is set up | Cloudflare's network | The videos and captions uploaded, kept until deleted |

For one client, `residency.get` (admins) answers with the services that are on for it: its
roles as resolved (an admin may point a role at another Bedrock model or at a provider whose key
is set) and the keys its environment holds. A provider a client connects later through a
connection (payments, text, mail, calendars) stores what passes through it where it chooses;
[stage 73](stages/73-connections-on-aws.md) adds those to the statement.

## What `cos` says when the parameter is wrong

`cos` reads the parameter before it changes anything and stops on the first parameter that does
not meet the contract, listing every problem at once, each naming the field and what it must be:

```
/composable-staging/deployment does not meet the deployment contract:
- box.instanceId is missing
- ports.web and ports.postgres are both 8081: each needs a port of its own
```

A missing parameter means the module has not been applied in that account and region. A number
too low lists the change for each number between the parameter's and the release's.

## Switches

The module's switches (`rds`, `multi_az`, `load_balancer`, `nat`, `fargate_host`) are off, and
contracts 2 and 3 describe that shape only. A switch that changes what `cos` must do (Postgres off the
box, for one) adds its fields under a later contract number.

## Running proved packs in the host

`COS_IN_HOST_PACKS`, in the environment of the fleet's web and worker processes alike, names the
packs to run in the host process instead of the sandbox: `COS_IN_HOST_PACKS=deals`
([ADR 2600](adr/2600-proved-packs-run-in-the-host-process.md)). It is for every client of the fleet
and is empty by default. A pack the release does not list as proved is warned about at start and
stays in the sandbox. To put a pack back, take its name out and restart both processes; no data
changes. Try a pack on staging before live, and watch its runs in run history: one that ran in the
host has no sandbox start time.
