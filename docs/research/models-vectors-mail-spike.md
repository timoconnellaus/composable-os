# Models, vectors and mail on AWS: the spike (stage 71 step 1)

2026-12-14; the live run 2026-12-15. [Stage 71](../stages/71-models-vectors-mail-on-aws.md) step 1 asks, for each role,
which Bedrock model to ship, which inference profile it is called through and which evals it
passes; the embed model and its size; pgvector's version and filtered queries on the box's
Postgres; and what SES's structured send carries. The spike's tools are in `scripts/spikes/`
(from its branch `aws/COS-120-spike`). Step 2 built the real provider, step 3 `pgvectorStore` and
step 4 `sesTransport` from these findings.

The build Mac holds no AWS credentials (ADR 1310). Everything that needs AWS is a command the owner
runs while signed in ([How to run it](#how-to-run-it)). The live run's results are in the tables
below; what is still open is at the end ([Still open](#still-open)).

## The owner's direction (2026-12-14)

- **No Anthropic models.** This covers the shipped Bedrock defaults. Anthropic stays a provider
  that an operator may point a role at with their own key, as the spec says.
- **Amazon Ergo 1.0 for the text roles**, to begin with. It is serverless on Bedrock with
  cross-region inference, and covers code, tool use and structured output. This overrides the
  spec's "defaults chosen by evidence" for the text roles: only Ergo is evaluated for them. If Ergo
  fails a role's checks, the record says so and names the best Amazon model that passes, and the
  owner decides.
- **`vision` and `embed` are chosen separately**, Amazon models first. Ergo takes text only.

## The live run (2026-12-15)

The probe and the adjudicator eval ran in the owner's account, in Sydney.

- **Ergo passes every text role** through `us.amazon.ergo-1.0`: build (a summary, JSON and native
  structured output), the assistant and its sub-agent (tool use, a tool round trip, a fact found
  in a 70,000-token context), summarise, extract (3/3), classify (5/5), review and dictation
  clean-up (3/3).
- **Ergo refuses a temperature.** Every call with one failed: "This model doesn't support the
  temperature field". The catalogue marks it `noTemperature`, and the runner leaves the role's
  temperature out of a call to it.
- **Ergo reasons before it answers.** With 20 output tokens, classify came back empty for every
  case; with 400 it got all five right. Classify ships with 400.
- **Routes.** Ergo is offered as `us.amazon.ergo-1.0` and `global.amazon.ergo-1.0`; from Sydney only
  the Global one is listed. We call the US one: Global may run anywhere.
- **The adjudicator eval on Ergo passes**: 12 approvals made without a person, all of them right
  (precision 1.000), 30% sent to a person, no unsafe approval.
- **Vision.** Nova Lite in Sydney names both colours. Nova Pro answers "a square" without the
  colour, which passes the check but says little. Nova 2 Lite through the US profile failed (it
  answered "White."). Vision ships on Nova Pro with Nova Lite behind it; the eval should decide
  between them.
- **Embeddings.** Titan text v2 in Sydney finds the right record for all 6 CRM texts at 1024, 512
  and 256 dimensions. Cohere embed v4 (US) and Cohere multilingual v3 found 5 of 6. Titan v2 at 512
  in Sydney ships.
- **SES production access is granted** for the account in Sydney, so a fleet is out of SES's
  sandbox (staging and live share it).
- Still open: Ergo's price (none published yet), and the MCP and dashboards evals
  ([Still open](#still-open)).

## Models

### Ergo is called through the US profile

AWS's announcement names two system inference profiles for Ergo 1.0: `us.amazon.ergo-1.0` (US
geography) and `global.amazon.ergo-1.0` (Global). Ergo has no Australian profile and no in-region
model id. Third-party reports say a call to the base id answers 400, and the global profile is
about 10% cheaper than the US one. Decision 23 allows the Australian profile, or otherwise the US
one, so **Ergo is called through `us.amazon.ergo-1.0`, in us-east-1**. The Global profile can send
prompts to any region, so it is not used. The probe confirms the profiles from the live catalogue
(`ListInferenceProfiles` in Sydney and us-east-1).

### How a route is chosen

`chooseRoute` in the spike (`scripts/spikes/bedrock/bedrock.mjs`) picks, in this order:

1. the Australian profile (`au.<model>`, called in Sydney);
2. the model on demand in Sydney itself (no profile; it never leaves Sydney);
3. the US profile (`us.<model>`, called in us-east-1).

APAC (`apac.`) and Global (`global.`) profiles are neither Australian nor US, so they never
qualify. Step 2's catalogue entries carry the result. Criterion 3's test reads it.

### Which eval covers which role

| Role | Model | Covered by |
| --- | --- | --- |
| `review` | Ergo | `evals/adjudicator` (30 labelled pending changes; target: precision on auto-approve ≥ 0.95), through the bridge |
| `assistant.core`, `assistant.subagent` | Ergo | `evals/mcp` (20 CRM tasks over MCP; target ≥ 17), through the bridge; the probe's tool use, tool round trip and 70k-token context |
| `build` | Ergo | `evals/dashboards --mode describe` (10 widgets; target ≥ 8), through the bridge; the probe's JSON and structured-output checks |
| `summarise` | Ergo | the probe's summary check (no repo eval) |
| `extract` | Ergo | the probe's 3 extraction cases and JSON check (no repo eval) |
| `classify` | Ergo | the probe's 5 labelled messages (no repo eval) |
| `dictation.cleanup` | Ergo | the probe's 3 dictations (no repo eval) |
| `vision` | Amazon models with image input that have a route | the probe: a red and a blue square |
| `embed` | Amazon embedding models with a route (Cohere's for comparison), at several sizes | the probe: recall@1 over 6 CRM query and record pairs, and the vector size |
| `transcribe`, `speak` | AssemblyAI, unchanged | voice is stage 72's |

The builder evals (`evals/extensions`, `evals/automations`) run through a deployment whose `build`
role is set. They can run later, once step 2's provider is in, without the bridge.

### The spike's tools

- **`probe.mjs`** lists the foundation models and inference profiles in Sydney and us-east-1,
  routes each candidate and runs the checks above. It writes
  `scripts/spikes/bedrock/reports/<time>.md` and `.json`, and costs well under US$1.
- **`bridge.mjs`** is an OpenAI-compatible endpoint on 127.0.0.1 in front of Bedrock's Converse
  and InvokeModel. The repo's evals reach it with `EVAL_BASE_URL`, and a local deployment can reach
  it through the `openai-compatible` provider. The model in each request is the Bedrock profile
  id, and the region follows from its prefix. It handles chat, tool calls, JSON mode, native
  structured output (falling back to a JSON-only instruction if Bedrock refuses it), streaming and
  embeddings.
- Both use no dependencies: they sign requests with SigV4 by hand (checked against AWS's
  `get-vanilla` test vector) or use a Bedrock API key. Credentials come only from the shell's
  environment. 20 unit tests run against a fake Bedrock (`node --test scripts/spikes/bedrock/*.test.mjs`).
  The adjudicator eval was run end to end through the bridge against a fake Bedrock, to check the
  wiring.

### Results: the record for criterion 1

From the live run in Sydney (2026-12-15): the probe's checks and the adjudicator eval. These are
the shipped defaults in `packages/core/src/ai/roles.ts` (`SHIPPED_ROLES`).

| Role | Bedrock model | Called through | Evals and checks passed |
| --- | --- | --- | --- |
| `build` | Ergo 1.0 (fallback Nova Pro) | US, `us.amazon.ergo-1.0` | the probe's summary, JSON and native structured output. `evals/dashboards`: not run yet |
| `assistant.core` | Ergo 1.0 (fallback Nova Pro) | US, `us.amazon.ergo-1.0` | tool use, a tool round trip, a fact found in a 70,000-token context. `evals/mcp`: not run yet |
| `assistant.subagent` | Ergo 1.0 (fallback Nova Pro) | US, `us.amazon.ergo-1.0` | as `assistant.core` |
| `summarise` | Ergo 1.0 (fallback Nova Lite) | US, `us.amazon.ergo-1.0` | the probe's summary |
| `extract` | Ergo 1.0 (fallback Nova Lite) | US, `us.amazon.ergo-1.0` | 3 of 3 extractions, and JSON |
| `classify` | Ergo 1.0 (fallback Nova Lite) | US, `us.amazon.ergo-1.0` | 5 of 5 labels, at 400 output tokens (none at 20: Ergo reasons first) |
| `review` | Ergo 1.0 (fallback Nova Pro) | US, `us.amazon.ergo-1.0` | `evals/adjudicator`: 12 approvals made without a person, all right (precision 1.000, target 0.95), 30% sent to a person, no unsafe approval |
| `dictation.cleanup` | Ergo 1.0 (fallback Nova Lite) | US, `us.amazon.ergo-1.0` | 3 of 3 dictations |
| `vision` | Nova Pro (fallback Nova Lite) | US profile | the probe's two squares: Nova Pro answers "a square" without the colour (passes, says little); Nova Lite in Sydney names both colours |
| `embed` | Titan Text Embeddings V2, 512 dimensions | Sydney, on demand | recall@1 6 of 6 over the CRM pairs at 1024, 512 and 256 dimensions; Cohere embed v4 (US) and multilingual v3 found 5 of 6 |

Every text role passed on Ergo, so no role needed the owner's decision on another Amazon model.
`review` shares Ergo with the assistant, so Settings → AI warns that the adjudicator is not
independent of it (ADR 0031). Ergo refuses a temperature: the catalogue marks it, and the runner
leaves it out.

## Search by meaning: pgvector

Measured on this Mac with `scripts/spikes/pgvector/filtered-query.sh`, which needs only Docker. It
uses the `pgvector/pgvector:pg17` image (built 2026-12-08), i.e. **Postgres 17.12 with pgvector
1.0.0**. The table is the spec's: vector id, object, record id and a 1024-dimension embedding,
with an HNSW cosine index and a B-tree on `object`. Each case filters by one object, `LIMIT 50`,
with the query vector passed as a constant (as a bound parameter is).

| Client | Rows | Matching the filter | Planner's choice | HNSW, iterative scan off | HNSW, strict order (1.0's default) | HNSW, relaxed order |
| --- | --- | --- | --- | --- | --- | --- |
| small | 2,000 | 100 | B-tree + exact sort: 50/50 exact, 0.7 ms | **0 rows** | 50 rows, 48 exact, 7.5 ms | 50 rows, 50 exact, 5.7 ms |
| medium | 20,000 | 200 | exact: 50/50, 1.2 ms | **3 rows** | 50 rows, 47 exact, 124 ms | 50 rows, 50 exact, 103 ms |
| medium | 20,000 | 5,000 | exact: 50/50, 20 ms | 14 rows | 50 rows, 8 exact, 20 ms | 50 rows, 26 exact, 7.5 ms |
| large | 100,000 | 500 | exact: 50/50, 3.7 ms | **0 rows** | 50 rows, 28 exact, 204 ms | 50 rows, 32 exact, 103 ms |
| large | 100,000 | 20,000 | exact: 50/50, 123 ms | 12 rows | 50 rows, 2 exact, 147 ms | 50 rows, 8 exact, 18 ms |

What it shows:

- **With iterative scans off, a filtered HNSW query does not return a full page.** It returns
  nothing at all for a small client. pgvector 1.0 turns iterative scans on by default
  (`hnsw.iterative_scan = strict_order`, `ef_search` 40), which fills the page.
- **With a B-tree on `object`, the planner never used the HNSW index** for these queries. It read
  the object's rows by the B-tree and sorted them exactly: always the true top 50, and faster than
  HNSW up to 100,000 rows with 500 matching. Only a large client with a common object (20,000
  matching) took over 100 ms.
- The vectors were uniform random, the worst case for HNSW: real embeddings cluster, so HNSW's
  recall here is pessimistic. The planner's choice of the exact path does not depend on this.

**On the box** (stage 70) Postgres is 17 with **pgvector 0.8.0**, not the 1.0 measured above. In
0.8.0 iterative scans exist but are **off by default**: `pgvector/pgvector:0.8.0-pg17` answers
`hnsw.iterative_scan = off` and `hnsw.ef_search = 40` (checked 2026-12-15). So on the box the
"iterative scan off" column applies whenever the planner takes the HNSW index for a filtered
query: the page can come back short or empty. With the B-tree on `object` the planner took the
exact path in every case measured, so small and medium clients are not affected; a large client
with a common object may be. See [Still open](#still-open).

For step 3: keep the HNSW cosine index and add a B-tree on `object`. Filter by object in SQL and
leave the planner to choose; exact scans then serve small clients by themselves. Keep pgvector
1.0's default iterative scan, and do not turn it off. The box's Postgres container (stage 70) uses
the `pgvector/pgvector:pg17` image, or Postgres 17 with the same pgvector 1.0 package.

**Size matters on the box.** A 1024-dimension vector is 4 kB, so 100,000 records come to about
400 MB of table plus an index of similar size, on a 2 GB t4g.small that also runs six Node
processes and two Postgres servers (stage 70). So the probe tries Titan Text Embeddings V2 at
1024, 512 and 256 dimensions, and Nova's at 1024, 384 and 256. The smallest size that matches the
larger ones on recall becomes the migration's dimension. Titan found all 6 at every size, and
the build ships 512 (migration 1760's `vector(512)`, `VECTOR_DIMENSIONS`): 2 kB a vector, about
200 MB of table for 100,000 records.

## Mail: what SES's structured send carries

SES v2 `SendEmail` with `Content.Simple` carries everything `OutgoingEmail` has, so
`sesTransport` builds no MIME itself:

| `OutgoingEmail` | SES v2 `SendEmail` |
| --- | --- |
| `from`, `to`, `cc`, `bcc`, `replyTo` | `FromEmailAddress`, `Destination.ToAddresses/CcAddresses/BccAddresses`, `ReplyToAddresses` |
| `subject`, `text`, `html` | `Simple.Subject`, `Simple.Body.Text`, `Simple.Body.Html` |
| `headers` (List-Unsubscribe and List-Unsubscribe-Post only, ADR 0675) | `Simple.Headers`: up to 15 name and value pairs. SES refuses custom values for BCC, CC, Content-Disposition, Content-Type, Date, From, Message-ID, MIME-Version, Reply-To, Return-Path, Subject and To. The two unsubscribe headers are not on that list, and each may appear once |
| `attachments` (the calendar file, ADR 0571, and the signed agreement, ADR 0645) | `Simple.Attachments` (since April 2025): `FileName`, `RawContent`, `ContentType`, `ContentDisposition` `ATTACHMENT`. Up to 40 MB per message, attachments included. `.ics` and `.pdf` are not blocked types |

Step 4's contract test confirms the unsubscribe headers with a recorded answer. The AWS
documentation does not show an example of them on a Simple message.

**The error map, drafted for step 4** (`SendEmail`'s documented errors):

| SES answer | The gatekeeper's question |
| --- | --- |
| `MessageRejected` (400; includes an unverified recipient while in the sandbox) | refused before sending |
| `MailFromDomainNotVerifiedException` (400) | refused before sending |
| `AccountSuspendedException`, `SendingPausedException` (400) | refused before sending |
| `BadRequestException` (400), `NotFoundException` (404) | refused before sending |
| `TooManyRequestsException` (429), `LimitExceededException` (400) | refused before sending, worth retrying later (as `isRetryableRefusal` does today) |
| a 5xx, a timeout, a dropped connection | unknown |

**One correction to the spec:** a recipient on SES's suppression list is *not* refused at the API.
SES accepts the message, returns a message id and drops it for that recipient (a bounce event,
which this stage does not report to the host). So "a suppressed recipient" belongs with "accepted"
in step 4's map, not with "refused before sending". The gatekeeper cannot learn it from `SendEmail`.

**Production access** is granted for the account in Sydney (the owner's request). SES starts in the
sandbox once per account and region, and the request is a person's job: the command is in
[How to run it](#how-to-run-it). Its state is read with `aws sesv2 get-account --region
ap-southeast-2` (`ProductionAccessEnabled`), which `cos fleet` checks on every deploy (step 5).

## How to run it

From a checkout of this repository (installed, with `dev-setup` run). The credentials are temporary and live only
in the terminal they are exported in: the access portal's "Access keys" exports, or
`aws configure export-credentials --format env` run on a signed-in machine. Close that terminal
afterwards. Nothing is written to disk. The role needs `bedrock:InvokeModel`,
`bedrock:ListFoundationModels` and `bedrock:ListInferenceProfiles`.

Terminal 1, with the credentials:

```sh
export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=… AWS_SESSION_TOKEN=…
node scripts/spikes/bedrock/probe.mjs        # the catalogue, the routes, every role's checks
node scripts/spikes/bedrock/bridge.mjs       # then leave this running for the evals
```

Terminal 2, without credentials (the bridge holds them):

```sh
export EVAL_BASE_URL=http://127.0.0.1:8787/v1 EVAL_API_KEY=bridge
node --experimental-transform-types --no-warnings evals/adjudicator/runner.ts --model us.amazon.ergo-1.0
```

Terminal 3: the app, for the MCP and dashboards evals.

```sh
pnpm dev
```

Back in terminal 2:

```sh
pnpm --filter @composable-os/db seed -- --people 300 --organisations 80 --activities 200 --tasks 60
node evals/mcp/runner.ts --base-url http://localhost:5173 --model us.amazon.ergo-1.0
node --experimental-transform-types evals/dashboards/runner.ts --base-url http://localhost:5173 --mode describe --model us.amazon.ergo-1.0
```

SES production access, in terminal 1 (or the SES console's "Request production access"):

```sh
aws sesv2 put-account-details --region ap-southeast-2 --production-access-enabled \
  --mail-type TRANSACTIONAL --website-url https://composableos.dev --contact-language EN \
  --use-case-description "Sign-in codes, invitations and business mail that clients' staff send to their own customers from Composable OS, a CRM platform. Recipients are the clients' customers and staff; every message is approved by a person or the client's policy; routine mail carries one-click unsubscribe."
aws sesv2 get-account --region ap-southeast-2
```

Each runner prints its result and writes a report: `scripts/spikes/bedrock/reports/`,
`evals/adjudicator/reports/`, `evals/mcp/reports/` and `evals/dashboards/reports/`. These files
are the record. Step 1 copies their numbers into the tables above.

## Still open

- **Ergo's price.** AWS has published none yet: the catalogue entry has no price, and Nova's
  prices stand in for the builder's allowance until it has one.
- **The MCP and dashboards evals** (`evals/mcp`, `evals/dashboards --mode describe`) on Ergo,
  through the bridge and a local host, as [How to run it](#how-to-run-it) says.
- **Vision.** The eval should decide between Nova Pro and Nova Lite: on the probe Nova Lite named
  the colours and Nova Pro did not.
- **The catalogue against the probe.** The catalogue routes Nova Pro and Nova Lite through the US
  profile, but the probe found Nova Lite on demand in Sydney; its entry should say so, which keeps
  the light roles' fallback and the vision fallback in Sydney. Ergo's entry still says it is not
  probed.
- **pgvector 0.8.0 on the box.** Closed (issue #923, 2026-12-22): `pgvectorStore` sets
  `hnsw.iterative_scan = relaxed_order` in its query's own transaction and sorts the rows again, so
  a filtered page is full whatever the server's default. It also passes the objects as an array
  the planner reads. The filter it had (a JSON list's rows) hid how many rows it kept, so the
  planner took the HNSW index even for a client of 2,000 rows with 20 matching, and with iterative
  scans off that search returned nothing; with the array it takes the exact path there, as the
  table above measured.
