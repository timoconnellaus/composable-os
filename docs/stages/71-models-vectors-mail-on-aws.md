# Stage 71: Models, search by meaning and mail on AWS

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs
[1310](../adr/1310-one-target-aws.md),
[1101](../adr/1101-postgres-the-only-database.md),
[0151](../adr/0151-provider-keys-as-workers-secrets-or-byok.md),
[0320](../adr/0320-erase-reaches-every-store.md),
[0330](../adr/0330-self-hosted-workers-ai-over-rest.md) and
[0616](../adr/0616-secrets-and-addresses-per-client.md); stages
[67](67-postgres.md), [68](68-host-on-node.md), [70](70-deploy-to-aws.md) and
[73](73-connections-on-aws.md); `packages/core/src/ai/client.ts`, `roles.ts`, `vectors.ts`,
`embedding.ts`, `hybrid.ts`, `usage.ts`, `admin.ts` and `platform.ts`, `apps/app/src/server/ai.ts`,
`apps/runner/src/extensions/embeddings.ts`, `packages/gatekeeper-email-send/src/transport.ts`,
`sender.ts` and `worker.ts`, `packages/db/src/registry-senders.ts`,
`packages/core/src/customers/sign-in-mail.ts`, `packages/core/src/intake/runtime.ts`.

Status: **spec agreed (2026-12-14)**. The owner agreed it in that day's interview (ADR 1310 decision 40).

> Revised 2026-12-14 ([ADR 1310](../adr/1310-one-target-aws.md)): AWS is the only target. Each step
> replaces the Cloudflare piece (Workers AI, AI Gateway, Vectorize, the Email Service binding) and
> deletes it in the same pull request; nothing keeps a Cloudflare default or adapter beside the AWS
> one. The owner's residency rule (decision 10) answers the old questions 2 and 3: models may run
> outside Australia when that is better. Video waits for its own stage (decision 7). Mail is SES in
> Sydney, from `<client>.composableos.dev` until a client adds DKIM for its own domain (decision 22).

## Goal

The host's model calls go to Bedrock, search by meaning uses pgvector in each client's schema, and
the host's mail goes out through SES in Sydney, from the fleet's domain or the client's own. Code
still asks for a role and never a model id. The Cloudflare services these replace are deleted.

## What exists today (from the code)

- **Roles** (`packages/core/src/ai/roles.ts`): twelve roles (`build`, `assistant.core`,
  `assistant.subagent`, `summarise`, `extract`, `classify`, `embed`, `vision`, `review`,
  `dictation.cleanup`, and the speech roles `transcribe` and `speak`). A role resolves through
  three layers: shipped defaults (`SHIPPED_ROLES`), deploy config (`AI_MODEL_ROLES`), admin
  overrides in the database (`resolveRoles`). Each choice is checked against what the role needs:
  tool use, JSON schema, context size, vision, embedding size (`capabilityProblems`).
- **Every shipped text default is a Workers AI model** (`@cf/...`), with a Workers AI fallback. The
  speech roles default to AssemblyAI. Providers are a fixed list (`PROVIDERS`): Workers AI,
  Platform AI, OpenAI, Google, OpenRouter, DeepSeek, Anthropic, an OpenAI-compatible endpoint, a
  custom provider, AssemblyAI.
- **The client** (`client.ts`) builds each provider with the Vercel AI SDK: Workers AI over REST
  through the deployment's AI Gateway (ADR 0330) or the `AI` binding; other providers through the
  gateway's unified endpoint, or directly with a key from a Worker secret. **Platform AI**
  (`platform.ts`) is Workers AI through one shared gateway in the platform's Cloudflare account,
  for hosted deployments.
- **AI Gateway does four jobs:** one endpoint for every provider, usage and spend per role from
  its logs (`admin.ts`), stored provider keys (ADR 0151), and payload logging switched off on
  every call (ADR 0320). About 50 source files outside tests name it.
- **Usage can already be counted without a gateway:** `usage.ts` adds up tokens per day, role
  and provider from the client's own report.
- **Settings, AI sets a provider key through the Cloudflare API** (`cloudflareAiAdmin`), as a
  Worker secret.
- **Vectors** (`vectors.ts`): core uses the port `VectorStore` (`upsert`, `deleteByIds`, `query`
  with an object filter, `getVector`). `vectorizeStore` adapts the Vectorize binding
  (`VectorizeLike`); `memoryVectorStore` serves tests. The adapter is chosen in
  `apps/app/src/server/ai.ts` and `apps/runner/src/extensions/embeddings.ts`.
- **The index** `cos-records` has 384 dimensions (`VECTORIZE_DIMENSIONS`), cosine, from
  `@cf/baai/bge-small-en-v1.5`. A model of another size is refused when configured.
- **Embedding bookkeeping is in the database** (`core_embedding`, `core_embedding_queue`). The
  embed model's id is part of each record's text hash, so changing the model re-embeds everything
  once (`embedding.ts`).
- **Hybrid search** (`hybrid.ts`) merges text and vector results; with no vector store the
  ranking is the text one. Text search is Postgres full-text search already
  (`packages/db/postgres/search.sql`). No pgvector table exists.
- **Mail out:** the `email-send` gatekeeper hands an approved message to `EmailTransport`
  (`transport.ts`): `send(OutgoingEmail)` returning a message id. Today that is Cloudflare Email
  Service's `send_email` binding. Its error codes decide whether a message was refused before
  sending or its outcome is unknown.
- **Sender domains per client** are in the registry (`registry_sender_domains`: domain, client,
  `verified`), written only by the operator (`cos client sender add|verify|unverify|remove`,
  `packages/db/src/registry-senders.ts`). A domain is marked verified by hand once the operator
  has checked it is onboarded to Email Sending in the deployment's Cloudflare account. On a host of many clients the gatekeeper allows a sender only on
  the client's verified domains (`assertSenderOfClient` in `sender.ts`).
- **The host's own mail** (sign-in codes, invites) goes through the same gatekeeper, as a kind a
  human admin must let through (`sign-in-mail.ts`, `HostMail` in `packages/core/src/invites.ts`).
- **Mail in** is an Email Worker `email()` handler in `packages/gatekeeper-email/src/email.ts`
  (stage 73's).
- **Public forms** check a Turnstile token against Cloudflare (`intake/runtime.ts`); without
  `TURNSTILE_SECRET_KEY` a public form answers nothing.
- **Other Cloudflare services the host names:** Cloudflare Images for resizing, optional
  (`apps/app/src/server/media.ts`, the `IMAGES` binding); Cloudflare Access as a sign-in
  (`packages/auth/src/cloudflare-access.ts`); the edge rate-limit rule `cos` prints
  (`edgeRuleStep`, `packages/create-composable-os/src/client-repo.ts`).
- **Not anywhere:** a Bedrock provider, pgvector, an SES transport.

## Decided by the owner

From [ADR 1310](../adr/1310-one-target-aws.md) (2026-12-14), the numbers being its decisions:

| # | Decision |
| --- | --- |
| 1, 2 | AWS is the only target. Each pull request swaps a Cloudflare piece for its AWS one and deletes the old |
| 7 | Video waits for the stage that moves it. Nothing live uses Stream |
| 10 | What we store stays in Sydney. Model calls and outside providers may run elsewhere when that is better |
| 11 | Postgres runs on the fleet's box, one database per fleet, a schema per client |
| 22 | Mail goes through SES in Sydney. A client sends from `<client>.composableos.dev` until it adds DKIM records for its own domain, then from its own. Sending from a person's Gmail or Microsoft 365 mailbox is connection work after stage 73 |
| 23 | Models through Bedrock, through the Australian inference profile where a model has one, otherwise the US. Code asks for a role. Search by meaning moves to pgvector |

## The design in one page

| Today on Cloudflare | After this stage | Seam |
| --- | --- | --- |
| Workers AI and Platform AI through AI Gateway | Bedrock, through the Australian profile or the US | a provider in `roles.ts` and `client.ts` |
| Vectorize index `cos-records` | a pgvector table in each client's schema | `VectorStore` |
| Email Service binding | SES in Sydney | `EmailTransport` |
| A sender domain onboarded by hand in Cloudflare | an SES identity, verified by its DKIM records | the registry's sender domains |

Nothing above the seams changes. A role is still the only thing code names.

## The model

### Models

- **A `bedrock` provider** joins `PROVIDERS`: no key, since the host's role is allowed to invoke
  the chosen models and profiles (stage 70's module grants it). Its models join the catalogue with
  their capabilities, so the existing checks apply.
- **Where a call goes.** A catalogue entry names the inference profile it is called through: the
  Australian profile (Sydney and Melbourne) where the model has one, otherwise a US profile. The
  client calls Bedrock's endpoint in the profile's home region. Prompts and replies pass through
  that region and are not kept there (invocation logging stays off); nothing we store leaves
  Sydney.
- **The shipped defaults become Bedrock's.** `SHIPPED_ROLES` is one set again, chosen in step 1:
  for each role the best model that passes its needs and the existing evals, Australian profile
  first when two are close. A role is never shipped without a model because the better one runs
  in the US.
- **Workers AI, Platform AI and AI Gateway are deleted:** their providers, `workers-ai-rest.ts`,
  `platform.ts`, the gateway paths in `client.ts` and `admin.ts`, the `AI` binding and
  `cloudflareAiAdmin`. Usage and spend come from `usage.ts` and the catalogue's prices.
- **Other providers stay** (OpenAI, Anthropic, Google and the rest): an operator who sets a key
  with stage 70's secret command may point a role at one. A key is never set from Settings.
  Settings, AI shows roles and usage.
- **Speech** (`transcribe`, `speak`) keeps AssemblyAI; voice is stage 72's.

### Search by meaning

- **`pgvectorStore`** implements `VectorStore` over the client's database handle: a core table in
  the Postgres migration set holding the vector id, the object, the record id and the embedding,
  with a cosine index. `query` filters by object in SQL and returns a similarity (higher is
  nearer), at most 50.
- **Per client by construction:** the table is in the client's schema, so erase, export and the
  box's backups (ADR 1310 decision 13) already cover it.
- **The dimension** is fixed by the embed default chosen in step 1 and written in the migration.
  The existing check refuses an embed model of another size.
- **No vectors are carried.** The gym is installed again (ADR 1310 decision 8), and embeddings are
  derived data: the backfill queues every record and re-embeds it without new code. Until it
  finishes, search uses text only.
- **The box's Postgres image includes pgvector** (stage 70). Step 1 confirms the version and
  whether a filtered query on the approximate index returns a full page for a small client, or an
  exact scan serves small clients better.
- **Vectorize is deleted:** `vectorizeStore`, `VectorizeLike`, the binding and the index.

### Mail

- **`sesTransport`** implements `EmailTransport` with SES v2 in Sydney: from, to, cc, bcc,
  reply-to, text, HTML, the unsubscribe headers and the two kinds of attachment the gatekeeper
  makes. It builds the MIME message itself where SES's structured send cannot carry an attachment
  or a header (step 1 confirms which).
- **Errors** map onto the question the gatekeeper asks today: refused before sending (an
  unverified sender, a suppressed recipient, a paused or sandboxed account, a limit) or unknown.
  The transport's contract test runs against SES's fake and its recorded answers.
- **The `send_email` transport is deleted** in the same pull request. The gatekeeper keeps running
  where it runs until stage 73 moves it into the connections process.
- **SES's suppression list** is on. It holds addresses at rest, in Sydney.

### Sender domains

- **The fleet's domain.** Stage 70's module creates one SES domain identity for the fleet's mail
  domain, with Easy DKIM and a custom MAIL FROM, and writes its records in that domain's Cloudflare
  DNS (DNS stays on Cloudflare, ADR 1310 decision 6). Live's mail domain is `composableos.dev`;
  staging's is `staging.composableos.dev`, so a staging client never sends as the live client of
  the same id. SES lets a verified domain send from its subdomains, so every client sends from
  `<client>.<mail domain>` with no record of its own. `cos client add` puts that domain in the
  client's sender domains, verified.
- **A client's own domain.** `cos client sender add <client> <domain>` (the command exists) now
  also creates an SES identity for the domain in Sydney, tagged with the fleet, and prints the
  three DKIM records and the MAIL FROM records for the client to add at its DNS host. The domain is
  added unverified, as today. `cos client sender verify` asks SES and marks the domain verified only
  once SES has seen its DKIM records; it is no longer a person's say-so. From then the client's mail
  goes from it; until then it keeps sending from `<client>.<mail domain>`. `remove` deletes the
  identity. The registry's rules
  (one client per domain tree, operator writes only) are unchanged; only what "verified" checks
  changes.
- **Which address a message comes from** is the client's own domain when one is verified,
  otherwise `<client>.composableos.dev`. The local part is as today (`HostMail`).
- **Sending is limited by AWS too.** Every identity is tagged with its fleet, and the fleet's role
  may send only through identities with its own tag, so staging cannot send as live. The host's own check
  (`assertSenderOfClient`) stays.
- **Production access.** SES starts every account in its sandbox, once per account and region.
  Asking AWS for production sending is a person's job, done once for the account (staging and live
  share it). `cos deploy` checks it and the fleet identity's state, and says what to do when either
  is missing.
- **Bounces and complaints** are not reported to the host in this stage.

### What else on Cloudflare the host uses

| Service | On AWS |
| --- | --- |
| Turnstile | Kept. It is called over HTTPS from any host and holds no record; it sees a visitor's address and browser. Without its key public forms stay closed |
| Cloudflare Images | Deleted. The original picture is served, as today without the binding |
| Cloudflare Access sign-in | Deleted |
| The edge rate-limit rule `cos` prints | Deleted from `cos`; the rule is CloudFront's WAF in stage 70's module |
| Stream | Untouched. Video waits (ADR 1310 decision 7) |

The residency statement (stage 70) names each outside service that is on: the US Bedrock profile
for each role that uses it, any other model provider with a key set, AssemblyAI, Turnstile.

## Out of scope

- The assistant and voice (stage 72).
- The gatekeepers' runtime, mail in and every other connection (stage 73).
- Sending from a person's own Gmail or Microsoft 365 mailbox: connection work after stage 73.
- Video. It waits for its own stage (ADR 1310 decision 7).
- Bounce and complaint events reaching the host; resizing pictures; a CAPTCHA of AWS's own.

## Acceptance criteria

1. A written record lists, for each role, the Bedrock model chosen, the profile it is called
   through, and the evals it passed.
2. With no deploy config every text role resolves to `bedrock`, and `packages/core`'s AI tests
   pass with the new defaults against fakes.
3. A call goes through the Australian profile when its model has one, and through the US profile
   only when it has not: a test reads the profile each catalogue entry would use.
4. Usage per role and day is shown in Settings, AI with no gateway.
5. No source file outside tests names Workers AI, Platform AI, AI Gateway, Vectorize or the
   `send_email` binding; `pnpm lint` refuses them coming back.
6. `pgvectorStore` passes the same contract tests as `memoryVectorStore`; two clients' vectors
   are in separate schemas and a query for one never returns the other's.
7. A client installed with no vectors is searchable by text at once and by meaning after the
   backfill, with no command run.
8. Erasing a record removes its vector in the same unit of work as its bookkeeping row.
9. `sesTransport` passes the transport contract; each SES refusal maps to "refused before
   sending" or "unknown" as the table in its tests says.
10. On staging, a client with no domain of its own receives its sign-in code from
    `<client>.staging.composableos.dev`, signed with DKIM and passing DMARC.
11. A client's own domain, once its DKIM records are added and `cos client sender verify` passes,
    is where its next mail comes from; before that, `verify` refuses and mail still comes from the
    fleet's domain.
12. A send by staging's host through live's fleet identity, or through a live client's own-domain
    identity, is refused by AWS.
13. `cos deploy` reports a sandboxed SES account or an unverified fleet identity.
14. The residency statement names every outside service that is on.

## Dependencies

Stage 68 (the host on Node). Stage 70 (the box, its role's Bedrock and SES permissions, the fleet's
SES identity, the secret command, the residency statement). Model access in the AWS account, which
a person may have to request per model, and SES production access, which a person requests. Stage
73 builds on this stage's transport.

## Migrations and numbers

One Postgres migration for the vector table. The first build step claims a block for its ADRs and
migration in [`docs/parallel-work.md`](../parallel-work.md).

## Suggested build order

1. **Spike: what Bedrock and SES offer.** For each role, the candidate models, which have the
   Australian profile, and how each does on the role's needs and the evals; the embed model and its
   size; pgvector's version on the box's Postgres and filtered-query behaviour; what SES's
   structured send carries. Production access requested. Written up, a default proposed per role.
2. **Bedrock:** the provider, the profiles, the new defaults, usage with no gateway; Workers AI,
   Platform AI and AI Gateway deleted. Criteria 1 to 5.
3. **`pgvectorStore`** and its migration, with the contract tests; Vectorize deleted. Criteria 6
   to 8.
4. **`sesTransport`,** the error map and the contract test; the `send_email` transport deleted.
   Criterion 9.
5. **Sender domains on SES:** the fleet's domain, a client's own domain (`cos client sender`),
   the identity tags and the checks in `cos deploy`. Criteria 10 to 13.
6. **The other Cloudflare services and the docs:** Images and Access deleted, the edge rule moved,
   the residency statement's list, `docs/deploying.md` and the AI guide. Criterion 14.

Steps 2 to 4 can run side by side after step 1.

## Decided by this spec, open to override

- **Defaults chosen by evidence in step 1,** not named here; the better model wins over the
  Australian profile when the difference is real.
- **No AI gateway.** Usage is the host's own count.
- **pgvector behind `VectorStore`,** in the client's schema.
- **Vectors are never moved;** they are rebuilt.
- **Provider keys are the operator's,** not set from Settings.
- **One SES identity for the fleet's domain,** not one per client subdomain; an identity per
  client only for its own domain.
- **Staging sends from `<client>.staging.composableos.dev`,** live from
  `<client>.composableos.dev`.
- **Turnstile stays,** as an outside service the statement names.
- **Cloudflare Images and Access are deleted,** not replaced.

## Questions for the owner

None open. The old questions are answered by ADR 1310: video waits (decision 7); models outside
Australia are allowed, the Australian profile first (decisions 10 and 23); the assistant's role
gets the best model available.

## Status

Spec agreed (2026-12-14). Each build step changes its own line here (CONTRIBUTING.md, Working in
parallel).

Step 1's live run in the owner's account (2026-12-15) is in
`docs/research/models-vectors-mail-spike.md`, with what is still open. Steps 2 to 4 were built
offline from the findings (SigV4 against AWS's published vectors, Bedrock and SES faked at the
fetch boundary); the live run agreed with their defaults.

- **Step 1** — built — commit f7cd7d6e6; commit f90286345; commit df41f0d0f — Spike: what Bedrock and SES offer, the embed model, pgvector on the box
  `docs/research/models-vectors-mail-spike.md` holds the record for criterion 1: every text role
  passes on Amazon Ergo 1.0 through the US profile (the probe's checks; the adjudicator eval at
  precision 1.000), vision on Nova Pro with Nova Lite behind it, embed on Titan Text Embeddings V2
  at 512 in Sydney (6 of 6 at every size). SES production access is granted for the account. The
  box runs Postgres 17 with pgvector 0.8.0, whose iterative scans are off by default (checked
  against its image). The spike's tools (the probe, the bridge, the pgvector experiment) are in
  `scripts/spikes/`, from branch `aws/COS-120-spike`. Deviations: the write-up was finished after
  steps 2 to 5 were built, from the live run; still open, as the write-up lists: Ergo's price, the
  MCP and dashboards evals, Nova Pro or Nova Lite for vision, the catalogue's Nova Lite route
  (the probe found it in Sydney; the catalogue says US), and a filtered HNSW query on pgvector
  0.8.0 (`pgvectorStore` sets no `hnsw.iterative_scan`).

- **Step 2** — built — commit b2092f6a1 — Bedrock: the provider, the profiles, the defaults, usage; Workers AI and AI Gateway deleted.
  `@ai-sdk/amazon-bedrock` signed by `@composable-os/aws` (the box's role through IMDSv2, or
  `AWS_*` keys); `bedrock` needs no key and is on with `AI_BEDROCK=true` (a new var for stage 70
  to set; on the box Docker needs the IMDS hop limit at 2). `bedrockRoute`: Australian profile,
  else Sydney on demand, else the US profile; never APAC or Global (`ai-bedrock.test.ts` reads
  each catalogue entry's). Defaults, at the owner's word (no Anthropic models, Amazon's own, Ergo
  first): Amazon Ergo 1.0 on every text role but vision (fallback Nova Pro, or Nova Lite for the
  light roles), Nova Pro for vision, Titan Text Embeddings V2 at 512 for embed; speech stays
  AssemblyAI. Migration 1761 counts usage per model too, priced from the catalogue; Settings, AI
  shows each role's profile and its usage and cost. Deleted: the `workers-ai`, `platform` and
  `custom` providers, `workers-ai-rest.ts`, `platform.ts`, `admin.ts`, the gateway paths,
  `ai.setProviderKey`, `ai.deleteProviderKey`, `ai.connectGateway`, `judge.setKey` (keys are the
  operator's secrets), the `workers-deepseek-flash` preset and the `AI` binding; the judge is
  called directly (`JUDGE_HOSTED` replaces the platform gateway's signal). `pnpm lint` refuses the
  deleted services' names in host source (`check-stray-names.mjs`). Deviations: Ergo is the
  default with no price and no probe yet (its catalogue entry is marked unprobed; Nova's prices
  are used for the builder's limit meanwhile); review shares Ergo with build, so Settings warns
  that review is not independent until step 1's evals pick another; the Cloudflare deploy engine
  (`packages/release`, `create-composable-os`, `scripts/deploy.mjs`, `deploy-inputs.json`) still
  names Workers AI, AI Gateway and Vectorize and is left to stage 97, and the Google, Microsoft and
  web search gatekeepers' Workers AI calls to stage 73 (both allowed by the lint); the Settings
  screen lost its key and gateway dialogs with no new frame (only shared parts, removed or
  reworded).

- **Step 3** — built — commit 00d7710f6 — `pgvectorStore` and its migration; Vectorize deleted.
  Migration 1760: `core_vectors` (vector(512), cosine HNSW) in each client's schema, created only
  where the `vector` extension exists (the box's Postgres must create it as a superuser; the
  shared test Postgres has none, so those tests skip there and ran on a pgvector image). One
  contract suite runs against `memoryVectorStore` and `pgvectorStore`; two clients' schemas never
  answer each other; erase deletes a vector in the record's own unit of work; the backfill embeds
  an installed client with no command. Deleted: `vectorizeStore`, the per-client `VECTORIZE`
  wrapper, its draft part and the operator's `vectors-delete-page` (a client's vectors go with its
  schema).

- **Step 4** — built — commit 237f2d199 — `sesTransport`, the error map and the contract test; the `send_email` transport deleted.
  SES v2 `SendEmail` in Sydney, signed by `@composable-os/aws`; the error table maps each SES
  refusal to refused before sending or unknown (a 4xx with no known code counts as refused). The
  suppression list is the account's (SES keeps it; the spec's "addresses at rest" holds).
  `SES_FETCHER` is a test seam only (a service binding the tests use in place of a socket).



- **Step 5** — built — commit fe08f6b40; commit e66c5e2a3 — Sender domains on SES: the fleet's domain, a client's own domain, the checks
  `cos client add` on a fleet whose deployment names its mail domain (contract 3, `mail.domain`) puts `<client>.<mail domain>` in the client's sender domains, verified, with no identity of its own. `cos client sender add <client> <domain>` makes an SES identity in the fleet's region tagged with the fleet (Easy DKIM, MAIL FROM `mail.<domain>`) and prints its three DKIM CNAMEs and the MAIL FROM MX and TXT; the domain is added unverified. `verify` asks SES and marks it verified only once its DKIM is verified; `remove` deletes the identity. An identity of another fleet is refused. A fleet deploy says what stops its mail: SES's sandbox (production access not granted) and the mail domain's identity not verified. Deviations: (1) on a contract 2 fleet (no `mail`) `client add` makes no sender and says so; the private module writes contract 3 to turn it on; (2) built against the fake only: acceptance 10 to 12 wait for a client on staging; (3) the host's choice of the From domain (own when verified) is step 4's transport, not built here.

- **Step 6** — built — commit a7a7aa328; commit acb0a8fa1; commit ef4ebde49 — The other Cloudflare services and the docs
  Cloudflare Access deleted: the `cloudflare-access` adapter (stage 97 listed it too; done here),
  `CF_ACCESS_*`, the Access layout, the invite's `access` sign-in (`user.invite` no longer returns
  `signIn`), `cos install --identity`, and the screens' Access branches (wording removed, no new
  frame). Cloudflare Images: the media route's resizer seam deleted; the original is served. The
  edge rule: `edgeRuleStep` and `web.routes` deleted from `cos`; `docs/deploying-to-aws.md` names
  the rate-based rule on CloudFront's web ACL as the module's. The residency statement:
  `residency.get` (admins, not on MCP) and `outsideServices` in `packages/core/src/residency.ts`
  name every outside service that is on for a client (Bedrock's US profile with its roles, each
  provider with a key, AssemblyAI, the judge, Turnstile, Stream); the fleet's statement is in
  `docs/deploying-to-aws.md`, "Where data is". `docs/deploying.md`'s In-app AI is Bedrock's (its
  AI Gateway, DeepSeek-on-Workers-AI and Access sections deleted) and the AI guide
  (`docs/guides/approvals-and-ai.md`) describes Bedrock, pgvector and the statement. `pnpm lint`
  refuses the adapter's names in host source. Deviations: (1) the statement has no screen yet (an
  operation only; Settings → AI already shows each role's route); (2) the Cloudflare deploy
  engine (`packages/release`) still types `cloudflare-access` in its saved state and fixtures,
  left to stage 97 with the rest of it; (3) `packages/client/src/session.ts` keeps a comment
  naming Access, since changing it makes 96 block pictures stale; it goes when they are next
  drawn; (4) the edge rule on CloudFront is the private module's, not checked from here; (5) the
  redactor test now lists `COS_AWS_CREDENTIALS_FILE` (stage 70's path) as not a secret, which
  failed on the trunk.
