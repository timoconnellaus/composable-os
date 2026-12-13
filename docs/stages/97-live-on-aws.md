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

Status: **spec proposed (2026-12-14)**. Not built until the owner agrees it.

## Goal

The gym runs on the live fleet on AWS, at its own staff domain, and nothing of the host is left on
Cloudflare or Neon. The Cloudflare fleets (staging and live) and their Neon projects are shut down,
once the owner confirms, and the Cloudflare code is gone from this repository and the private one.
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
| The builder's checks on Cloudflare Containers | `apps/checks`, `scripts/release/push-checks-image.ts` | 70 step 8 |
| The Hyperdrive proof Worker | `apps/pg-proof` | nothing: deleted here |
| Twelve gatekeeper Workers (email, email-send, google, mcp, microsoft, payments, slack, slack-post, text, webhook, websearch, zoominfo), two more with fake configs only (accounting, booking-system), and what they share (`gatekeeper-interface`, `-kit`, `-observability`, `-configurator-ui`, `mcp-shared`, vendored from cloudflare-os, UPSTREAMS.md) | `packages/gatekeeper-*` | 73 (modules in the connections process); email-send and host mail by 71 (SES) |
| The deploy engine over the Cloudflare API (`cloudflare.ts` 1,370 lines, `fleet.ts`, the Workers half of `deploy.ts` and `update.ts`), the Hyperdrive lookup in `cos` (`postgres-deployment.ts`), `cos install` for one client | `packages/release`, `packages/create-composable-os` | 70 (the AWS engine); the single-client path is deleted here |
| Workers AI, AI Gateway, Vectorize, Cloudflare Email | `packages/core/src/ai`, the embeddings queue, mail | 71 (Bedrock, pgvector, SES) |
| The Workers test pool and workerd | two vitest configs; every Worker's tests | 68 (Node against a real Postgres, decision 25) |
| The `cloudflare-access` identity adapter | `packages/auth/src/cloudflare-access.ts` | nothing: deleted here (below) |
| A client repository's web app as a Worker | `templates/client/apps/web/wrangler.jsonc` | stage 75's published screen version, served by the host |
| `location` (a Cloudflare location hint, ADR 0580) | `packages/product` | removed in 70 |
| Cloudflare release and CI tooling: `install-test.yml`, `scripts/setup-ci-cloudflare.sh`, `gatekeeper-worker-types.mjs`, `check-d1-names.mjs`, the release manifest's wrangler-config generator and its golden | `.github/workflows`, `scripts` | 70 (install test); the rest here |
| Docs about Cloudflare as the host: `docs/cloudflare-costs.md`, `docs/deploying.md`'s Cloudflare and Neon sections, `docs/first-deploy.md` | `docs/` | here |
| The fleet's workflows with the Cloudflare token and the Neon connection string (`FLEET_CLOUDFLARE_API_TOKEN`, `FLEET_CLOUDFLARE_ACCOUNT_ID`, `FLEET_DATABASE_URL`) | `fleet-operate.yml`, `fleet-staging-check.yml` here; the private repository after stage 92 step 5 | 70 (OIDC to AWS); the secrets deleted here |

**Running on Cloudflare, outside the code:** the live fleet at `composableos.app` and staging at
`staging.composableos.app` (Workers named `composable-*` and `composable-*-staging`), frozen at
their release (decision 2); a Neon project for each fleet's database; the gym (`ghetto`) as the
live fleet's one client, with its staff domain a Cloudflare for SaaS custom hostname on
`composableos.app`; the gym's TV, which shows the signage screen from the live fleet's desk
hostname (it reads every 15 seconds when it has no live socket,
`packs/signage/blocks/signage-tv/screen-page.tsx`); and the staff's Claude connector to the gym's
`/mcp`.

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
| 1 | AWS is the only target; the Cloudflare code is deleted once live has moved |
| 2 | The Cloudflare fleet is frozen at its current release. A fix for the gym reaches it when the gym is on AWS |
| 4 | The order: 68, 69, 70 (staging goes up), 71, 72 to 74, then this stage |
| 6 | Only the host leaves Cloudflare now. A client's own domain is served by CloudFront with a certificate for that domain. The marketing site, the docs site, DNS, registration and the gym's own website stay |
| 8 | The gym is installed again on AWS, not copied. Its signage slides are loaded again and its staff invited again. Its class programs and members are not carried over, and nothing is read from Neon |
| 12 | Accepted with one box: a few seconds' blip on a deploy, minutes down if the box dies |

Standing: live fleet actions are the owner's to approve. The live environment's runs have him as
required reviewer (`fleet-live`), and nobody runs a live step, or anything that changes or deletes
the live fleet, its data, its DNS or the Neon projects, without his approval of that step.

## The design

### Who runs each step

Every step marked **live** below is run by the owner or with his approval of that step, from the
private repository's `fleet-live` environment or with the live deployer role. A build session
prepares the step, the commands and the check that shows it worked, and stops there. Steps on
staging and in the code follow the usual pull request rules.

### Before the cut-over

- **Staging has run on AWS** (stage 70) with screen work checked there, and stage 70's restore drill
  has passed.
- **Mail works** (stage 71): sign-in codes and invitations go through SES from
  `<client>.composableos.dev`.
- **The live fleet is up on AWS** (live): the private repository's module applied for
  `composable-live` on the shared box, `cos fleet install` run, its distribution's certificate for
  `composableos.app` and `*.composableos.app` issued (the validation records sit beside today's
  records and change nothing). Its hostnames still point at Cloudflare, so the owner checks it by
  resolving a hostname to the distribution on his own machine (`curl --resolve`, or a hosts-file
  entry).

### The cut-over

In this order, in the window the owner picks (question 2):

1. **The gym added** (live): `cos client add --product gym` with the owner's setup token for the
   first admin; its sender, `ghetto.composableos.dev`, until it adds DKIM records for its own
   domain (decision 22).
2. **Its slides loaded again** (live): from their sources, through the signage operations, as they
   were first made (decision 8). From here until step 4, nobody changes a slide on the old fleet;
   the owner tells the staff.
3. **The gym's staff domain readied** (live): `cos client hostname add` on the AWS fleet. The gym
   adds the certificate's validation record and the `_cos-client` TXT record now, and lowers its
   CNAME's TTL to five minutes a day ahead.
4. **The switch** (live): the fleet's records on `composableos.app` move from the Workers Custom
   Domains to the distribution (removing a Custom Domain removes its record, so each is replaced at
   once, as DNS only); the gym's staff domain CNAME moves from the Cloudflare for SaaS target to its
   CloudFront tenant. The old fleet's custom hostname and Workers routes are removed, so nothing
   reaches it by mistake. The smoke check runs through each hostname.
5. **The staff invited again** (live), after the switch, so the invitations and every passkey are
   made at the final address. Each person who uses Claude with the gym's `/mcp` connects it again:
   the old OAuth grants stayed with the old fleet.
6. **The TV paired again** (live): its screen token is new. If the desk hostname changed, the gym's
   website's TV page changes in the gym's own repository.
7. **A week's watch:** the owner and the staff use it; the alarms of stage 70 are on. A fix goes
   to staging, then live, as any release.

Nothing in these steps reads Neon or the old fleet's database. Members, bookings, class programs and
everything else on the old fleet stay there (decision 8).

### Shutting down the Cloudflare fleets

- **Staging** (`composable-*-staging` and its Neon project) is shut down as soon as AWS staging has
  run a release cleanly: it is frozen and nothing checks screens on it any more. The owner approves.
- **Live**, after the week's watch and only when the owner confirms: the `composable-*` Workers,
  queues, buckets, KV, Hyperdrive configurations, Containers and the Cloudflare for SaaS setting on
  `composableos.app` deleted, and the Neon project deleted (with a final dump first if question 3
  says so). The account keeps the two sites and DNS. If nothing left needs the Workers Paid plan
  (Durable Objects and Containers did), the owner cancels it.

### Removing the Cloudflare code

**From this repository,** once stages 68 to 74 are built and the live fleet is on AWS:

- Whatever of the table above the earlier stages left: `apps/pg-proof`, the `cloudflare-access`
  adapter, the single-client install (`cos install`, `npm create composable-os`'s install, the
  release's `crm` host bundle for it), the client template's web Worker, the release manifest's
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
- Carrying any of the gym's data from Neon, by dump, replication or the old host's operations.
- What a client repository's `cos deploy` does against a fleet (question 4 says what goes now).

## Acceptance criteria

1. The gym's staff domain is served by the live fleet on AWS through CloudFront, with the gym's own
   certificate; the smoke journeys pass on live; the owner and the staff sign in there.
2. The gym's TV shows its slides from the AWS fleet.
3. The Cloudflare account holds the two sites, DNS and registration, Stream, Turnstile and nothing
   of the host: no `composable-*` Worker, queue, bucket, KV namespace, Hyperdrive configuration,
   container or custom hostname. Neon holds no project of ours. (After the owner's confirmation.)
4. No setting, secret or workflow in either repository names Neon, the fleet's Cloudflare token or
   a Hyperdrive configuration.
5. `pnpm lint` refuses each case of the guard, shown by a test; the repository has no Workers code
   outside the two sites.
6. Every ADR in the list has its note; `docs/architecture.md`, `CONTEXT.md`, `docs/deploying.md`,
   the `start-client-app` and `product-gym` skills and `apps/marketing/SITE.md` say what is true,
   and the site no longer offers a Cloudflare deploy.
7. Each live step's run names the owner's approval.

## Dependencies

- **For the cut-over:** stages 68, 69, 70 and 71 built, and staging run on AWS.
- **For removing the code:** stages 72, 73 and 74 as well, since their Cloudflare halves are the
  last Workers code; or the owner's answer to question 1.
- Stage 92 step 5 (the private repository holds the fleet).
- The owner: the window, each live step's approval, the gym's DNS changes, telling the staff.

## Migrations and numbers

None. No ADR of its own is expected; the notes above amend existing ones.

## Suggested build order

1. **Staging on Cloudflare shut down,** with its Neon project.
2. **The live fleet up on AWS** (private, live): module, `cos fleet install`, the certificate, the
   owner's check.
3. **The cut-over** (live): the gym added, slides loaded, the domain readied, the switch, staff
   invited, the TV paired, the connector reconnected; the week's watch.
4. **Live on Cloudflare shut down,** with its Neon project, after the owner confirms.
5. **Cloudflare code removed from this repository,** with the guard.
6. **Cloudflare removed from the private repository.**
7. **Docs, skills, the site and the ADR notes.**

Steps 5 and 6 can run beside step 3's watch, but merge after step 4.

## Decided by this spec, open to override

- **The cut-over is a switch of DNS records,** not a move of data: the new fleet is ready, loaded
  and checked before anyone is pointed at it, and the old one stays untouched until the owner
  confirms.
- **Staff are invited after the switch,** so nothing they are sent names an address that goes away.
- **Staging on Cloudflare goes first,** as soon as AWS staging runs.
- **The `cloudflare-access` identity adapter is deleted:** it trusts a header that only Cloudflare
  Access in front of the host can set, and nothing is in front of the host but CloudFront.
- **Turnstile and Stream stay** as outside providers until a stage says otherwise.
- **The live fleet keeps `composableos.app`** and the gym keeps its staff domain, so no address
  anyone has saved changes.

## Questions for the owner

1. **Must the assistant, connections and live screens (stages 72 to 74) be built before the gym
   moves?** The gym's daily use (signage, staff, the `/mcp` connector) needs 68 to 71; its TV reads
   every 15 seconds without live updates; Code Mode is in 69. Until 72 and 73 land, the AWS fleet
   has no in-app assistant and no Google, Microsoft or payment connections. Every week on Neon
   carries the risk of 2026-12-13. **Recommended: cut over after 71,** and remove the Cloudflare
   code once 72 to 74 are built. If the gym relies on the assistant or a connection today, wait
   for that stage.
2. **When is the window?** The switch takes minutes, and slide edits are held from the reload to
   the switch. **Recommended: a weekday morning before the gym opens, with you there,** and the
   staff told the day before.
3. **What happens to the frozen live fleet's data?** Decision 8 carries nothing over. **Recommended:
   one final `pg_dump` of the Neon database, kept in the live fleet's backup bucket for 90 days and
   then deleted,** never restored into the new fleet, for a question about the old records. The
   alternative is to delete it with the project.
4. **What becomes of a client repository's deploy and the single-client install?** Both put a host
   on Cloudflare and go with it. **Recommended: delete both now;** a company's own product is a
   client on a fleet, and how its repository deploys its extensions and bespoke product to that
   client is a later stage. The `start-client-app` skill says so meanwhile.

## Status

Spec proposed (2026-12-14). Not agreed: no step is buildable until the owner answers the questions
above and agrees the spec. Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

- **Step 1** — not built — needs: stage 70 step 6, the owner's approval — Staging on Cloudflare shut down, with its Neon project

- **Step 2** — not built — needs: stage 70, stage 71, the owner's approval — The live fleet up on AWS

- **Step 3** — not built — needs: step 2, the owner's window and approval — The cut-over: the gym installed again, the switch, staff, the TV, the week's watch

- **Step 4** — not built — needs: step 3, the owner's confirmation — Live on Cloudflare shut down, with its Neon project

- **Step 5** — not built — needs: step 4, stage 72, stage 73, stage 74 — Cloudflare code removed from this repository, with the guard

- **Step 6** — not built — needs: step 4, stage 92 step 5 — Cloudflare removed from the private repository

- **Step 7** — not built — needs: step 5, step 6 — Docs, skills, the site and the ADR notes
