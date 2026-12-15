# Stage 97: Live on AWS, and Cloudflare removed

Read first: [`AGENTS.md`](../../AGENTS.md), [`docs/architecture.md`](../architecture.md)
(Deployment; the fleet, the registry and hostnames), ADRs [1310](../adr/1310-one-target-aws.md)
(the decisions this stage carries out), [1101](../adr/1101-postgres-the-only-database.md),
[1180](../adr/1180-products-in-repositories-of-their-own.md) and
[0619](../adr/0619-hostnames-and-cos-front.md); stages [68](68-host-on-node.md) to
[74](74-live-screens.md), especially [70](70-deploy-to-aws.md) (the box, the deploy and client
domains), and [92](92-products-in-their-own-repositories.md) (the private repository); the
`product-gym` skill; `docs/deploying.md` (Operating a host of many clients from GitHub);
`.github/workflows/fleet-operate.yml`; every `wrangler.jsonc`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40). The cut-over runs as soon as
its needs are built; there is no window, since no one uses the live fleet (decision 39).

## Goal

The gym runs on the live fleet on AWS, at its own staff domain, and nothing of the host is left on
Cloudflare or Neon. The Cloudflare fleets (staging and live) are shut down and their Neon projects
deleted with no copy, and the Cloudflare code is gone from this repository and the private one,
including a client repository's `cos deploy` to Cloudflare and the single-client install.
What stays on Cloudflare is the marketing site, the docs site, DNS, domain registration and the
gym's own website (ADR 1310 decision 6).

## What exists today (from the code, `main` at 2026-12-14)

The host as built runs on Cloudflare. Stages 68 to 74 replace each part and delete it as they go
(ADR 1310 decision 2); this stage deletes what is left and proves nothing remains. The table is
today's inventory and the stage that replaces each part.

| Part | Where | Replaced by |
| --- | --- | --- |
| cos-app: the staff, desk and customer surfaces, `/mcp`, two cron triggers, queue producers, R2 (`BLOBS`), KV (`OAUTH_KV`), 17 rate-limit bindings, the Durable Objects `AssistantAgent`, `AgentJob`, `LiveRoom` and `BuilderAgent` | `apps/app`, `wrangler.jsonc` | 68 (web process, files on S3, rate limits, OAuth's store), 72 (assistant, builder agent), 74 (`LiveRoom`) |
| cos-runner: Worker Loader (`LOADER`), Workflows (`cos-automation`, `cos-hello`), Queues (`cos-automation-events`, `cos-routine-delivery`), a per-minute cron, the Durable Objects `ExtensionWorkspace` (`@cloudflare/computer`), `CodeModeGate`, `IntegrationHost` and two fakes | `apps/runner`, `wrangler.jsonc` | 68 (worker process, our queue, source as rows), 69 (the sandbox; Code Mode's lease), 73 (`IntegrationHost`) |
| The operator's Worker | `apps/operator` | 70 (the operator container over SSM) |
| cos-front and Cloudflare for SaaS custom hostnames | `apps/front`; `packages/release` | 70 (CloudFront per client domain, the front rules in the web process) |
| The builder's checks on Cloudflare Containers | `apps/checks`, `scripts/release/push-checks-image.ts` | 69 step 8 (a Lambda function, decision 26) |
| The Hyperdrive proof Worker | `apps/pg-proof` | nothing: deleted here |
| Twelve gatekeeper Workers (email, email-send, google, mcp, microsoft, payments, slack, slack-post, text, webhook, websearch, zoominfo), two more with fake configs only (accounting, booking-system), and what they share (`gatekeeper-interface`, `-kit`, `-observability`, `-configurator-ui`, `mcp-shared`, vendored from cloudflare-os, UPSTREAMS.md) | `packages/gatekeeper-*` | 73 (modules in the connections process); email-send and host mail by 71 (SES) |
| The deploy engine over the Cloudflare API (`cloudflare.ts` 1,370 lines, `fleet.ts`, the Workers half of `deploy.ts` and `update.ts`), the Hyperdrive lookup in `cos` (`postgres-deployment.ts`), `cos install` for one client | `packages/release`, `packages/create-composable-os` | 70 (the AWS engine); the single-client install and a client repository's `cos deploy` to Cloudflare are deleted here (decision 30) |
| Workers AI, AI Gateway, Vectorize, Cloudflare Email | `packages/core/src/ai`, the embeddings queue, mail | 71 (Bedrock, pgvector, SES) |
| The Workers test pool and workerd | two vitest configs; every Worker's tests | 68 (Node against a real Postgres, decision 25) |
| The `cloudflare-access` identity adapter | `packages/auth/src/cloudflare-access.ts` | nothing: deleted here (below) |
| A client repository's web app as a Worker | `templates/client/apps/web/wrangler.jsonc` | stage 75's published screen version, served by the host |
| `location` (a Cloudflare location hint, ADR 0580) | `packages/product` | removed in 70 |
| Cloudflare release and CI tooling: `install-test.yml`, `scripts/setup-ci-cloudflare.sh`, `gatekeeper-worker-types.mjs`, `check-d1-names.mjs`, the release manifest's wrangler-config generator and its golden | `.github/workflows`, `scripts` | 70 (install test); the rest here |
| Docs about Cloudflare as the host: `docs/cloudflare-costs.md`, `docs/deploying.md`'s Cloudflare and Neon sections, `docs/first-deploy.md` | `docs/` | here |
| The fleet's workflows with the Cloudflare token and the Neon connection string (`FLEET_CLOUDFLARE_API_TOKEN`, `FLEET_CLOUDFLARE_ACCOUNT_ID`, `FLEET_DATABASE_URL`) | `fleet-operate.yml`, `fleet-staging-check.yml` here; the private repository after stage 92 step 5 | 70 (OIDC to AWS); the secrets deleted here |

**On Cloudflare, outside the code:** the live fleet at `composableos.app` and staging at
`staging.composableos.app` (Workers named `composable-*` and `composable-*-staging`), frozen at
their release (decision 2); a Neon project for each fleet's database; the gym (`ghetto`) as the
live fleet's one client, with its staff domain a Cloudflare for SaaS custom hostname on
`composableos.app`; the gym's TV, paired to the live fleet's desk hostname; and the staff's Claude
connector to the gym's `/mcp`. **The live fleet is down.** It stopped on 2026-12-13 when Neon's
free allowance ran out, no one uses it, and it is left down: Neon is not upgraded (decision 33).
The gym runs on its current system until this stage sets it up again on AWS.

**Stays on Cloudflare, and is not touched:** `apps/marketing` (cos-site, `composableos.dev`) and
`apps/docs` (cos-docs), with their workflows and the `MARKETING_CLOUDFLARE_*` secrets; DNS for
`composableos.app` and `composableos.dev`; domain registration; the gym's own website and its
repository. Stream stays until video moves (decision 7), so `cos fleet install --stream-…` and the
Stream runbook stay. Turnstile stays: it is an outside provider the host calls, like any other
(decision 10).

## Decided by the owner

From ADR 1310 (2026-12-14):

| # | Decision |
| --- | --- |
| 1 | AWS is the only target; the Cloudflare code is deleted |
| 2 | The Cloudflare fleet is frozen at its current release. A fix for the gym reaches it when the gym is on AWS |
| 4 | The order: 68, 69, 70 (staging goes up), 71, 72 to 74, then this stage. Amended by 27 and 28 |
| 6 | Only the host leaves Cloudflare now. A client's own domain is served by CloudFront with a certificate for that domain. The marketing site, the docs site, DNS, registration and the gym's own website stay |
| 8 | The gym is installed again on AWS, not copied. Its signage slides are loaded again and its staff invited again. Its class programs and members are not carried over, and nothing is read from Neon |
| 12 | Accepted with one box: a few seconds' blip on a deploy, minutes down if the box dies |
| 27 | Stage 74 (live screens) is built straight after stage 68, so it is built before the gym moves |
| 28 | The gym moves to AWS after stage 71 (mail and models), before stages 72 and 73. Until they land, the AWS fleet has no in-app assistant, no builder chat and no connections |
| 30 | A client repository's `cos deploy` to Cloudflare and the single-client install are deleted in this stage. The AWS deploy is the only one |
| 32 | The Cloudflare fleets' Neon projects are deleted with no copy when they are shut down |
| 33 | The live fleet is left down. It stopped on 2026-12-13 and no one uses it; Neon is not upgraded, and the gym is set up again on the AWS fleet |

On 2026-12-15, the owner: "You have my approval to move everything over." This is his approval of
the stage: the Cloudflare fleets shut down and their Neon projects deleted (step 1), the live fleet
up on AWS (step 2), the cut-over (step 3) and Cloudflare removed (steps 4 and 5). A GitHub
environment gate (`fleet-live`) is still his to pass on each run; nobody passes it for him.

Checked the same day: **the gym uses only its screens, and they do not run on either fleet.** The
TV is the gym's own website's `/tv` page (its `TvScreen` Durable Object), deployed from the gym's
own repository to the gym's own Cloudflare account; the live website has no platform address set
(`PLATFORM_HOST_URL` is set only on its staging). So shutting the fleets down (step 1) changes
nothing the gym sees. Only the gym's staging website points at `admin-staging.ghettomovement.com`
(the staging fleet), and it loses that with the staging fleet. The sentence above that has the TV
"paired to the live fleet's desk hostname" was wrong. In the cut-over, step 5 moves the TV from
the website's page onto the AWS fleet's screens: a change in the gym's own repository, opened as
a draft pull request for the owner, which also stays on the old page until the new one is checked.

These answer what this spec first asked: when the gym moves (28), what happens to the frozen live
fleet's data (32), and what becomes of a client repository's deploy and the single-client install
(30).

Standing: live fleet actions are the owner's to approve. The live environment's runs have him as
required reviewer (`fleet-live`), and nobody runs a live step, or anything that changes or deletes
the live fleet, its data, its DNS or the Neon projects, without his approval of that step.

## The design

### Who runs each step

Every step marked **live** below is run by the owner or with his approval of that step, from the
private repository's `fleet-live` environment or with the live deployer role. A build session
prepares the step, the commands and the check that shows it worked, and stops there. Steps on
staging and in the code follow the usual pull request rules.

### Nothing to keep running

The live fleet on Cloudflare is down and stays down (decision 33), and nothing is carried from it
(decisions 8 and 32). So the old fleet is not a fallback, nothing on it has to keep working while
the new one is readied, and there is no freeze on slide edits and no side-by-side check. Both
Cloudflare fleets are shut down first, as soon as AWS staging runs, and the live fleet's addresses
are then free to point at AWS from the start.

### Shutting down the Cloudflare fleets

Once AWS staging has run a release cleanly (stage 70), with the owner's approval (live):

- **Staging and live** on Cloudflare: the `composable-*` and `composable-*-staging` Workers,
  queues, buckets, KV, Hyperdrive configurations, Containers, Workers Custom Domains, the gym's
  custom hostname and the Cloudflare for SaaS setting on `composableos.app` deleted. Removing a
  Custom Domain removes its DNS record; the records for the AWS fleet are added in the next step.
- **Both Neon projects** deleted, with no dump or copy first (decision 32).
- The account keeps the two sites and DNS. If nothing left needs the Workers Paid plan (Durable
  Objects and Containers did), the owner cancels it.

### The live fleet up on AWS

- **Before it:** staging has run on AWS (stage 70) with screen work checked there, and stage 70's
  restore drill has passed. Mail works (stage 71): sign-in codes and invitations go through SES
  from `<client>.composableos.dev`. Live screens are built (stage 74, decision 27). The assistant,
  builder chat and connections (stages 72 and 73) are not needed (decision 28).
- **The fleet** (live): the private repository's module applied for `composable-live` on the shared
  box, `cos fleet install` run, its distribution's certificate for `composableos.app` and
  `*.composableos.app` issued, and the fleet's records on `composableos.app` pointed at the
  distribution as DNS only. The smoke check runs through each hostname.

### The cut-over

As soon as steps 1 and 2 are done, with the owner's approval of each live step (no window: no one
uses the live fleet, decision 39), in this order:

1. **The gym added** (live): `cos client add --product gym` with the owner's setup token for the
   first admin; its sender, `ghetto.composableos.dev`, until it adds DKIM records for its own
   domain (decision 22).
2. **Its slides loaded again** (live): from their sources, through the signage operations, as they
   were first made (decision 8).
3. **The gym's staff domain** (live): `cos client hostname add` on the AWS fleet; the gym adds the
   certificate's validation record and the `_cos-client` TXT record, and moves its staff domain's
   CNAME to its CloudFront tenant. The smoke check runs through it.
4. **The staff invited again** (live), once the staff domain answers, so the invitations and every
   passkey are made at the final address. Each person who uses Claude with the gym's `/mcp`
   connects it again: the old OAuth grants went with the old fleet.
5. **The TV paired again** (live): its screen token is new. If the desk hostname changed, the gym's
   website's TV page changes in the gym's own repository. (2026-12-15: the TV has never been on a
   fleet; this step moves it from the website's own page onto the AWS fleet's screens, above.)
6. **A week's watch:** the owner and the staff use it; the alarms of stage 70 are on. A fix goes
   to staging, then live, as any release.

Nothing in these steps reads Neon or the old fleet's database, which are gone by then. Members,
bookings, class programs and everything else the old fleet held are not carried over (decisions 8
and 32).

### Removing the Cloudflare code

**From this repository,** once stages 68 to 74 are built and the Cloudflare fleets are shut down:

- Whatever of the table above the earlier stages left: `apps/pg-proof`, the `cloudflare-access`
  adapter, the single-client install (`cos install`, `npm create composable-os`'s install, the
  release's `crm` host bundle for it) and a client repository's `cos deploy` to Cloudflare
  (decision 30), the client template's web Worker, the release manifest's
  wrangler-config generator and golden, `check-d1-names.mjs`, `setup-ci-cloudflare.sh`,
  `gatekeeper-worker-types.mjs`, `wrangler` and `@cloudflare/workers-types` outside the two sites,
  and the fleet workflows' Cloudflare and Neon secrets.
- `defineHost`'s Worker names (`app`, `runner`, `gatekeeperPrefix`) give way to the AWS names stage
  70 uses; `pnpm lint`'s retired-name rule refuses the old ones.
- **A guard,** in `pnpm lint`: a `wrangler.jsonc` outside `apps/marketing` and `apps/docs`, an
  import of `cloudflare:*`, `@cloudflare/workers-types`, `agents` or `@cloudflare/computer`, or the
  Cloudflare API's host name in code outside the two sites is refused.
- `docs/cloudflare-costs.md` deleted; `docs/deploying.md` and `docs/first-deploy.md` describe AWS
  only. Research notes (`docs/research/`) and ADRs are records and keep their words.
- UPSTREAMS.md: the vendored cloudflare-os code either became modules in the connections process
  (stage 73), with the local changes noted, or is removed with its entry.
- The `start-client-app` skill says a company's own product is a client on a fleet; how its
  repository deploys its extensions and bespoke product to that client is a later stage.

**From the private repository:** the Cloudflare and Neon secrets in its environments, any workflow
or script that reads them, and anything in `hosts/composable` that names a Worker.

**Not in either repository:** the gym's website (it stays on Cloudflare in its own repository) and
the two sites' workflows.

### ADRs noted at that point

Each ADR whose Cloudflare part is now gone gets a dated note, "superseded by ADR 1310 (stage 97)",
unless the stage that replaced its part already gave it one: 0004 (Worker topology), 0006 (the
dynamic runtime on Cloudflare's computer), 0043 (the executor and stable loader ids), 0151
(provider keys as Workers secrets), 0154 (the embeddings queue and Vectorize), 0163 (the deploy
engine over the Cloudflare API), 0164 (the update procedure, for its Cloudflare steps), 0165 (the
installer CLI), 0168 (the real-account install test), 0169 (gatekeepers in releases), 0180 (AI
Gateway per deployment), 0330 (Workers AI over REST), 0344 (agents as child Durable Objects), 0352
(Durable Object migrations), 0580 (the location hint), 0612 and 0614 (ClientDb), 0618 (the
operator's Worker), 0619 (cos-front and Cloudflare for SaaS), 1003 (DeepSeek on Workers AI), 1031
(live updates on a Durable Object), 1092 (the checks on Containers), 1100 (two targets), 1230 and
1240 (the runner Worker). ADR 1310's own status then says its "once stage 97 is built" has happened.

## Out of scope

- Moving the gym's website, the marketing site, the docs site or DNS off Cloudflare.
- Video: Stream stays until its own stage.
- Carrying any of the gym's data from Neon, by dump, replication or the old host's operations, or
  keeping a copy of it (decision 32).
- What a client repository's deploy does against a fleet: a later stage. This stage only deletes
  its deploy to Cloudflare (decision 30).

## Acceptance criteria

1. The gym's staff domain is served by the live fleet on AWS through CloudFront, with the gym's own
   certificate; the smoke journeys pass on live; the owner and the staff sign in there.
2. The gym's TV shows its slides from the AWS fleet.
3. The Cloudflare account holds the two sites, DNS and registration, Stream, Turnstile and nothing
   of the host: no `composable-*` Worker, queue, bucket, KV namespace, Hyperdrive configuration,
   container or custom hostname. Neon holds no project of ours, and no dump of either was kept.
   (After the owner's approval.)
4. No setting, secret or workflow in either repository names Neon, the fleet's Cloudflare token or
   a Hyperdrive configuration.
5. `pnpm lint` refuses each case of the guard, shown by a test; the repository has no Workers code
   outside the two sites.
6. `cos install`, `npm create composable-os`'s install and a client repository's `cos deploy` to
   Cloudflare are gone; `cos deploy` reaches only an AWS fleet.
7. Every ADR in the list has its note; `docs/architecture.md`, `CONTEXT.md`, `docs/deploying.md`,
   the `start-client-app` and `product-gym` skills and `apps/marketing/SITE.md` say what is true,
   and the site no longer offers a Cloudflare deploy.
8. Each live step's run names the owner's approval.

## Dependencies

- **For shutting down the Cloudflare fleets:** stage 70 step 6 (staging up on AWS). Nothing needs
  the old live fleet (decision 33).
- **For the cut-over:** stages 68, 69, 70 and 71 built, and stage 74 (built straight after 68,
  decision 27); staging run on AWS. Not stages 72 and 73 (decision 28).
- **For removing the code:** stages 72, 73 and 74 as well, since their Cloudflare halves are the
  last Workers code.
- Stage 92 step 5 (the private repository holds the fleet).
- The owner: each live step's approval, the gym's DNS changes, telling the staff.

## Migrations and numbers

None. No ADR of its own is expected; the notes above amend existing ones.

## Suggested build order

1. **The Cloudflare fleets shut down** (live): staging and live, with their Neon projects deleted
   and no copy kept.
2. **The live fleet up on AWS** (private, live): module, `cos fleet install`, the certificate, the
   records on `composableos.app`, the smoke check.
3. **The cut-over** (live): the gym added, slides loaded, its staff domain, staff invited, the TV
   paired, the connector reconnected; the week's watch.
4. **Cloudflare code removed from this repository,** with the guard, the single-client install and
   a client repository's `cos deploy` to Cloudflare.
5. **Cloudflare removed from the private repository.**
6. **Docs, skills, the site and the ADR notes.**

Steps 4 and 5 need step 1 but not the cut-over, so they can run beside steps 2 and 3; step 4 also
waits for stages 72 and 73.

## Decided by this spec, open to override

- **The old live fleet is not a fallback.** It is down and is deleted first, with staging, so its
  addresses point at AWS from the start (decisions 32 and 33).
- **Staff are invited after the staff domain answers,** so nothing they are sent names an address
  that goes away.
- **The `cloudflare-access` identity adapter is deleted:** it trusts a header that only Cloudflare
  Access in front of the host can set, and nothing is in front of the host but CloudFront.
- **Turnstile and Stream stay** as outside providers until a stage says otherwise.
- **The live fleet keeps `composableos.app`** and the gym keeps its staff domain, so no address
  anyone has saved changes.

## Status

Spec agreed (2026-12-14). Each
build step changes its own line here (CONTRIBUTING.md, Working in parallel).

- **Step 1** — built — no commit (operations) — The Cloudflare fleets shut down, with their Neon projects deleted and no copy
  2026-12-16, with the owner's approval the same day: on the owner's Cloudflare account, the 13
  `composable-*` Workers (app, runner, checks, front, operator, the email gatekeeper, the staging
  client database; staging and live), their 24 queues (consumers removed first), 2 KV namespaces,
  4 R2 buckets (the live blobs bucket held 11 of the gym's media files, deleted with it), 2
  Hyperdrive configurations, 2 D1 databases, the Custom Domains `callback.composableos.app` and
  `ghetto-preview.composableos.app`, the custom hostname `admin.ghettomovement.com` and the
  fallback origin `clients.composableos.app`, and the records `clients.composableos.app` and
  `clients.staging.composableos.app`. Neon: `cos-fleet-staging` and `cos-fleet-live` deleted, no
  dump. No Containers were the fleets'. Checked before and after: the gym's TV (the Stair TV) and
  its slides are the gym's own website on the gym's own Cloudflare account; the live website has no
  platform address, the slides on the TV reach only the website and its booking links, and the TV
  stayed online. Left on purpose: the marketing and docs sites, DNS, the AWS staging records, the
  Cloudflare for SaaS add-on (empty), and three other Neon projects (`cos-install-test`,
  `cos-fleet-staging-check`, `composable-os`) and the `cos-pg-proof` Hyperdrive configuration,
  which were never a fleet. Whether the Workers Paid plan is still needed is the owner's call.

- **Step 2** — not built — needs: step 1, stage 70, stage 71, stage 74, the owner's approval — The live fleet up on AWS

- **Step 3** — not built — needs: step 2, the owner's approval — The cut-over: the gym installed again, its staff domain, staff, the TV, the week's watch

- **Step 4** — not built — needs: step 1, stage 72, stage 73, stage 74 — Cloudflare code removed from this repository, with the guard, the single-client install and the Cloudflare `cos deploy`

- **Step 5** — not built — needs: step 1, stage 92 step 5 — Cloudflare removed from the private repository

- **Step 6** — not built — needs: step 3, step 4, step 5 — Docs, skills, the site and the ADR notes
