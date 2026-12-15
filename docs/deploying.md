# Deploying

Deploying for the first time? Follow [first-deploy.md](first-deploy.md). This page is the reference.

> **Stage 68 (ADR 1310):** the app and the runner run on Node and are no longer Cloudflare
> Workers; stage 70 ([70-deploy-to-aws.md](stages/70-deploy-to-aws.md)) deploys them on AWS. Their
> `wrangler.jsonc` is now `wrangler.test.jsonc`, a test-only config; a release carries no app or
> runner Worker, and `pnpm run deploy` refuses. What this page says of deploying `crm-app` and
> `crm-runner` to Cloudflare describes the hosts installed before stage 68.

Every deployment needs a Postgres database as well as a Cloudflare account (ADR 1101): Neon, or any
other Postgres the Workers can reach over TLS. Cloudflare's Hyperdrive sits between the Workers and
the database.

One deployment = one Cloudflare account (ADR 0001), with one exception: a client repo's
environments (a staging host and a live host of one product) sit side by side in one account, each
with its own names (ADR 0450, [below](#environments)). A deployment has two Workers and one
Postgres schema (the names here are a CRM install's; a client product's host is `<id>-app`, `<id>-runner`
and so on):

| Resource | Name | Notes |
| --- | --- | --- |
| Worker | `crm-app` | UI, server functions, `/api/*`. Public. |
| Worker | `crm-runner` | Workflows, Worker Loader, extension runtime. No public URL (`workers_dev: false`); reached only through `crm-app`'s `RUNNER` service binding. |
| Hyperdrive configuration | `crm` | Bound as `HYPERDRIVE` to both Workers, pointed at your Postgres. Made by name on the first install; its origin is set again on every install and upgrade, so a changed password is taken up. Hyperdrive keeps the password; `cos` never writes it anywhere. |
| Postgres schema | `host` | The records, in the database the connection string names: built from the release's baseline on the first install, migrated by each upgrade. |
| R2 bucket | `crm-blobs` | Bound as `BLOBS` to both Workers: full bodies of synced email (stage 6a, ADR 0112). Created by name on the first deploy. |
| Gatekeeper Workers | `crm-gatekeeper-<name>` | Optional, one per integration you use; bound to `crm-runner` as `GATEKEEPER_<NAME>`. See [integrations.md](integrations.md). |

Workers Paid is required (Durable Objects with SQLite, Workflows, Worker Loader).

No account IDs, resource IDs or connection strings are committed. The committed `wrangler.jsonc`
files have no database binding: the deploy engine adds `HYPERDRIVE` (and `COS_DATABASE`,
`COS_SCHEMA`) to the Workers it uploads. The Workers that reach the database are placed in its
cloud region when the host name says one (Neon, RDS), else placed by probing it.

## Configuration

`IDENTITY_PROVIDER`, `AUTH_ALLOW_SIGNUP`, `APPROVAL_FLOOR` and the approval and MCP settings below are plain vars in `apps/app/wrangler.jsonc`: change them
there (in your fork) to switch adapter. Everything else is a **secret** on `crm-app`, set with
`wrangler secret put <NAME> --name crm-app`, through the deploy script (below), or in the dashboard.
`apps/app/.dev.vars.example` lists the same names for local development.

| Name | Kind | Needed when | Purpose |
| --- | --- | --- | --- |
| `IDENTITY_PROVIDER` | var | always | `better-auth`, the only adapter (stage 71 deleted `cloudflare-access`) |
| `AUTH_ALLOW_SIGNUP` | var | Better Auth | `false` (default): only the first user can sign up; everyone else is invited (Settings → People and access → Users and roles). `true`: open password and Google sign-up to anyone. Keep it `false` |
| `NATIVE_REDIRECT_URIS` | var | optional | The app addresses (`gymapp://signed-in`) a native app's browser-based staff sign-in may hand its code to, exactly, comma separated (ADR 0455), and `http://127.0.0.1/cos-sign-in`, `cos content import`'s door on any port (ADR 0470). `cos deploy` sets both (the app's only with a mobile app); the installer sets the loopback one when unset. The page asks the person to confirm before the code goes (ADR 0457). Empty: `/native/staff-sign-in` is not served |
| `APPROVAL_FLOOR` | var | optional | Approval-policy floor the org's preset can never loosen (ADR 0011/0018). JSON keyed by actor (`human`, `assistant`, `mcp`, `automation`, `extension` or `*`) then risk class (or `*`), with `auto`, `review`, `deny` or `{"autoUpTo": n, "above": "review"}`. Example: `{"*":{"destructive":"review"}}`. Empty: no floor. Malformed: every operation is refused |
| `APPROVAL_EXPIRY_DAYS` | var | optional | Days before a pending action (an AI change waiting for approval) expires. Default `7` |
| `API_ALLOWED_ORIGINS` | var | optional | Origins a browser may call the HTTP surface (`/api/v1`) from, comma separated, such as a client app's site, for its customers and the public only: a staff session from it is refused. Phones and servers send no origin and are not affected. Empty (default): none but the app's own |
| `DESK_HOSTNAME` | var | for desk signing | The desk origin's hostname, `desk.` before the host's (stage 44 step 6, ADR 0649): the business's enrolled tablet runs there, on the same Worker, which serves it only the tablet's pages and calls. `cos deploy` and the installer set it, and add the hostname as a custom domain, when the host is on a custom domain; empty (workers.dev, a hosted tenant): no desk signing and no enrolled devices. Locally `pnpm dev` sets `desk.localhost` |
| `DESK_SECRET` | secret | for desk signing | The key enrolment codes, enrolled devices' credentials, desk codes and desk session tokens are kept under (HMAC, ADR 0780). At least 32 random characters, different from every other secret; the installer and `cos deploy` make it once on a custom domain (a host updated only from Settings → Platform → Updates gets it at its next `cos deploy`, or by `wrangler secret put DESK_SECRET`). Changing it revokes every enrolled device in effect (their credentials no longer match): enrol them again |
| `CUSTOMER_AUTH_SECRET` | secret | for customers | Signs customer sessions (stage 22). Must differ from `BETTER_AUTH_SECRET`. Unset: no customer session exists, and every caller of the HTTP surface who is not staff is the public |
| `MCP_ACCESS_TOKEN_TTL` | var | optional | MCP access token lifetime in seconds. Default `3600`; refresh tokens last 30 days |
| `MCP_RESOURCE` | var | optional | The public `/mcp` URL tokens are bound to, e.g. `https://crm.example.com/mcp`. Default: the request's origin + `/mcp`. Set it when the app answers on several hostnames |
| `BETTER_AUTH_SECRET` | secret, **required** | always | Signs sessions. At least 32 random characters: `openssl rand -hex 32` |
| `BETTER_AUTH_URL` | secret | Better Auth, recommended | Public origin, e.g. `https://crm.example.com`. Inferred from requests when unset |
| `GOOGLE_CLIENT_ID` | secret | Google sign-in | OAuth client; redirect URI `<origin>/api/auth/callback/google` |
| `GOOGLE_CLIENT_SECRET` | secret | Google sign-in | |
| `COS_UPDATE_TOKEN` | secret | optional | Scoped API token for in-app updates ([Updates](#updates)) |
| `COS_RELEASE_VERSION` | var | releases | The installed release; set by the release manifest, empty from source |
| `COS_RELEASE_REPO` | var | releases | GitHub repository releases are read from (default `timoconnellaus/composable-os`) |
| `COS_ACCOUNT_ID` | var | releases | The account the self-updater deploys to; set by the installer |

`BETTER_AUTH_SECRET` is declared in `secrets.required`, so wrangler refuses to deploy `crm-app`
without it. Staff sign in with the host's own sign-in (Better Auth): stage 71 deleted the
Cloudflare Access adapter, since nothing in front of the host on AWS but CloudFront could set its
header.

### Local development

`pnpm dev` creates `apps/app/.dev.vars` from `.dev.vars.example`; put local secrets there,
including provider keys (`AI_KEY_DEEPSEEK`, `AI_KEY_OPENAI`, …), `TYPESAFE_API_KEY`,
and `GOOGLE_CLIENT_*`. Every name in the file reaches the host.

`pnpm dev` runs the host on Node (stage 68 step 7): `apps/app/node/dev.mjs` reads the process
environment and every name in `apps/app/.dev.vars`, and starts the host with the role `all` and
Vite's dev server in one process. Start its services first with `docker compose up -d` (Postgres and
MinIO, `compose.yaml`). Until stages 71 to 74 land it has no models or mail, no assistant or builder
chat, no connections and no live screens, and the bindings later steps of stage 68 bring answer
"not on the Node host yet" (`apps/app/src/node/pending.ts`).

The database locally is a Postgres container (`node scripts/postgres.mjs`, Docker, port 54329)
that every checkout on the machine shares, each with a schema of its own; `pnpm dev` starts it and
builds the schema from the baseline when it is absent, and `vite dev` adds a local `HYPERDRIVE`
binding to it (CONTRIBUTING.md, "Postgres locally").

The first user of a deployment (Better Auth sign-up) becomes its admin; an installed pack's principal is not a user here. On a host of many
clients only the first admin the operator named, by the setup link (see "A client's first admin"
under "A host of many clients"). After that, an admin adds people on Settings → People and access → Users and roles with an invite
(ADR 0455): the address, the role, and optionally a pack role or permissions the account holds from
the start. With Better Auth the person signs in on the sign-in page with "Email me a code"; the
code, and the invite email, go out from the host's mail connection (also on Settings → People and access → Users and roles, the
same one customer codes use), and that connection's sends must be set to apply without review on
Settings → Platform → Integrations.

MCP OAuth clients, grants and hashed tokens are rows in the client's own schema
(`core_oauth_kv`, stage 68 step 4); there is no KV namespace to make. Connecting Claude is
described in [`mcp.md`](mcp.md).

### Rate limits

MCP and Code Mode are rate limited with the [Workers Rate Limiting
binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) (ADR 0091),
declared under `ratelimits` in `apps/app/wrangler.jsonc`. It needs no account setup or database writes,
and it needs Wrangler 4.36.0 or later.

| Binding | Key | Default | Counts |
| --- | --- | --- | --- |
| `MCP_RATE_LIMIT` | connected app | 120 per 60 s | every `/mcp` request (HTTP 429 with `Retry-After` when over) |
| `MCP_WRITE_RATE_LIMIT` | connected app | 30 per 60 s | non-read operations over MCP (tool error `rate_limited`) |
| `CODE_MODE_RATE_LIMIT` | user | 10 per 60 s | Code Mode runs |
| `CUSTOMER_RATE_LIMIT` | customer account and operation | 60 per 60 s | a customer's calls over the HTTP surface (`rate_limited`, HTTP 429) |
| `CUSTOMER_CODE_RATE_LIMIT` | mailbox asked for (a `+tag`, and Gmail's dots, folded away) | 3 per 60 s | customer sign-in code requests |
| `CUSTOMER_CODE_ADDRESS_RATE_LIMIT` | client address, hashed (an IPv6 address by its /64) | 60 per 60 s | sign-in code requests and attempts, one count for staff, customer and practitioner sign-in (ADR 0940) |
| `STAFF_FEED_RATE_LIMIT` | a calendar feed, by a hash of its token | 10 per 60 s | fetches of a staff member's calendar feed (ADR 0628): 429 with `Retry-After` when over |
| `STAFF_FEED_ADDRESS_RATE_LIMIT` | client address, hashed | 120 per 60 s | calendar feed fetches from one address, before any token is looked up (a calendar provider fetches many people's feeds from few addresses) |
| `CUSTOMER_FEED_RATE_LIMIT` | a customer's calendar feed, by a hash of its token | 10 per 60 s | fetches of a customer's calendar feed (ADR 0890): 429 with `Retry-After` when over |
| `CUSTOMER_FEED_ADDRESS_RATE_LIMIT` | client address, hashed | 120 per 60 s | customer calendar feed fetches from one address, before any token is looked up |
| `PUBLIC_RATE_LIMIT` | client address (hashed, an IPv6 address by its /64, an IPv4-mapped one by its IPv4) and operation | 600 per 60 s | a call from outside the org to a public read, for floods only (ADR 0940) |
| `PUBLIC_WRITE_RATE_LIMIT` | client address and operation | 120 per 60 s | a public write; `contact.stop` counts only tokens that are not valid |
| `PUBLIC_ASSET_RATE_LIMIT` | client address and operation | 1200 per 60 s | `media.serve` and `media.play` (a page shows many pictures) |
| `PUBLIC_CALLER_RATE_LIMIT` | a signed-in account, or a guest's order or personal link, and the group | 10 per 60 s | order starts, `order.checkout`, `subscription.start`, `discount.check` with `order.applyCode`, `intake.submit`; also bound by cos-runner (same namespace) for a pack tool's calls |
| `PUBLIC_SHARED_RATE_LIMIT` | the client app and the operation | 6000 per 60 s | calls over the client-app binding whose Worker names no visitor address (an older template) |
| `PUBLIC_CODE_SURGE_RATE_LIMIT` | one key for the whole host | 30 per 10 s | promo code checks, only while wrong codes are over the hour's host-wide ceiling (2,000); also bound by cos-runner |
| `CUSTOMER_CODE_NEW_RATE_LIMIT` | one key for the whole host | 20 per 60 s | codes sent to addresses that only "anyone starting a subscription" lets sign in (ADR 0459); over it, nothing is sent, the answer is unchanged and admins are told once an hour. **Unlike the others, a missing binding sends no such code** (shut, not open) |

To change a limit, edit its `simple.limit` (any positive integer) or `simple.period` (`10` or
`60` seconds only) and redeploy. Limits are **approximate**: Cloudflare counts per location and
syncs counts eventually, so a client can briefly go over, and a client whose requests reach
several locations gets roughly the limit in each. That is enough to stop a runaway agent; it is
not an exact quota. Each `namespace_id` must be an integer that is unique in your account
(`4101`–`4115` by default): change them if another Worker in the account already uses those ids,
since bindings that share a namespace share counters. If a binding is missing, requests are not
limited and the Worker logs a warning. For the `PUBLIC_*` ones (ADR 0940) every call that could not
be counted is logged as an error (at most once a minute per isolate), the admins are told once a
day, and the status page's "Rate limits" line names the missing bindings; wrong promo codes are
still counted, in the database. Rate-limited requests show up in Workers Logs as 429s.

#### Public calls: the host's limits, and a rule at the edge

The host limits every call to an operation open to the public (ADR 0940), with the `PUBLIC_*`
bindings above: per client address for floods only, set high because many people share one address
(a venue's wifi, a gym's network, a carrier's NAT), and per caller (a signed-in account, a guest's
order) on what is costly or guessable. On the HTTP surface the address is the connection's; over
the client-app binding it is a forwarded `cf-connecting-ip`, else the visitor the web app names in
`cos-visitor-address` (the template does). Wrong promo codes are counted per caller in the database: 20 from
an account or guest order (50 from an address for a guest naming no order) in a quarter-hour, and
that caller's codes are refused for 15 minutes. Nothing needs setting up for this.

- **Leave Cloudflare's "Pseudo IPv4" on "Add header" or off, never "Overwrite headers"**: it puts a
  made-up IPv4 address for each IPv6 address in `cf-connecting-ip`, which defeats counting an IPv6
  client by its /64.
- **A server calling the public surface** (a Worker in another Cloudflare account, a back office)
  arrives from Cloudflare's or its host's address and shares one bucket with every other such
  caller. Give it the client-app binding, or sign it in.

A rule at the edge stops a flood before it reaches the host. On AWS it is a rate-based rule on
CloudFront's web ACL, made by the fleet's module ([docs/deploying-to-aws.md](deploying-to-aws.md#what-the-module-must-provide-at-the-edge));
`cos` no longer prints a Cloudflare rule for a zone (stage 71). Keep it at a flood level, or it
locks out a shared network before the host would.

#### Forms: Turnstile

A form the public answers (stage 29, ADR 0722) is checked with Cloudflare Turnstile before the host
keeps anything. Create a Turnstile widget (Cloudflare dashboard → Turnstile, managed mode) listing
the hostnames forms are drawn on: the host's own (its form page, `/f/<slug>`) and the business's
site (the same page through the web app's binding, and the `forms-form` block). Set its **secret
key** on cos-runner, where a pack's tool and the door (`intake.submit`) run, and its **site key** on
cos-app, which the form page draws the widget with (ADR 0728; not a secret, kept as one so it stays
out of `wrangler.jsonc`); a client app's own block takes the same site key in the app's widget:

```sh
wrangler secret put TURNSTILE_SECRET_KEY   # in apps/runner; scripts/deploy.mjs also reads it from the environment
wrangler secret put TURNSTILE_SITE_KEY     # in apps/app; scripts/deploy.mjs also reads it from the environment
```

It is an env-only secret: never in the database, an input or the audit log. Without it, forms take answers
from signed-in customers and staff only; every public answer is turned away and admins are told
once a day. A testing host uses Cloudflare's documented test keys (a secret that always passes).
The edge rule above counts the calls a form sends (`/api/v1/op/`) and the form page's own paths
(`/f/`, `/form`).
Without the site key, a public form's page says it cannot be sent there. `scripts/deploy.mjs`
refuses Cloudflare's test keys for either name. Local development and the
e2e suite use Cloudflare's test keys (`scripts/dev-setup.mjs`). Not yet tried with a real site key
on a live host.

#### Customer sign-in

Customers sign in at `/api/customer-auth/*` with a code sent by email. It needs
`CUSTOMER_AUTH_SECRET` (a secret, different from `BETTER_AUTH_SECRET`) and an org email-send
connection chosen for the host's mail (Settings → People and access → Users and roles, "The host's mail"; or
`customer.settings.update` `emailConnectionId`). The host sends the codes itself, through that
connection, as the system user, as its own kind of send, "Send sign-in codes" (`email.signin`,
ADR 0456). A human admin turns on "Send sign-in codes without review" on Settings → People and access → Users and roles (or that
kind's auto-approval on Settings → Platform → Integrations); it needs the Balanced approval policy, and an
`APPROVAL_FLOOR` that does not review automations' outbound sends. Until all of this holds, a code
request, customer's or staff member's, answers that sign-in is not set up, and no code is made:
a code that would wait for review is never sent. Only the host's fixed code email goes out this
way; every other email still follows the approval policy. `cos deploy` does not turn it on.

Who may sign in as a customer is a human admin's choice on Settings → People and access → Users and roles ("Who can sign in as a
customer", `customer.settings.update` `signup`, ADR 0458): **only people you invite** (the
default), **people you invite and anyone who has bought** (the buyer's address of an order that was
paid, in full or in part, even if refunded since; a checkout only started does not count), or
**anyone**. A business that sells to guests and wants them to see their tickets later picks the
middle one. On top of any of them, **also anyone starting a subscription**
(`startingSubscription`, ADR 0459): while a plan is on sale to the public, any new address may get
a code, so a new visitor confirms their address and starts the plan signed in, with its free
trial. In effect anyone can make a customer account while a plan is on sale; codes this sends are
also limited for the whole host (`CUSTOMER_CODE_NEW_RATE_LIMIT`). It includes people already in
the records (a contact, a past buyer): confirming the address signs them in to that Person and its
own orders, tickets and subscriptions. Sign-up opens the moment a plan goes on sale, whoever
publishes or prices it; admins are told when it does. The limit's binding is part of the release,
so an existing host gets it at its next update; until then, no code goes out by this switch.
Every address is answered the
same whichever is chosen. `cos deploy` and `product.ts` never set any of it.

#### A company's web app on its own hostname (stage 24)

A client repo (`cos create`, `cos init`) deploys its host and its web app with `cos deploy`, which
does what follows. These are also the steps to wire a web app by hand. The web app is its
own Worker on the company's hostname (`shop.example.com`); the host keeps its own address, which
may be a subdomain (`admin.example.com`), and staff sign in there.

1. In the web app's wrangler config, one service binding to the host's app Worker and its
   `ClientApp` entrypoint, and no database, R2, KV or secret of its own. The host of a client product
   `shop` is `shop-app` (`shop-staging-app` for its staging environment):
   ```jsonc
   "services": [{ "binding": "HOST", "service": "shop-app", "entrypoint": "ClientApp" }]
   ```
   The binding serves customer sign-in (`/api/customer-auth/*`), practitioner sign-in
   (`/api/practitioner-auth/*`, ADR 0581) and the HTTP surface (`/api/v1/op/*`,
   `/api/v1/manifest`) for customers, practitioners and the public only. It never reads a staff
   session and refuses a bearer token (ADR 0421).
2. On the host, `CUSTOMER_AUTH_URL` is the web app's origin (`https://shop.example.com`).
   Customer cookies are then for that origin (`__Secure-` and `Secure` on https), and Better Auth
   refuses a sign-in posted from any other page, the host's own included. `cos deploy` sets it,
   and makes `CUSTOMER_AUTH_SECRET` once per deployment ([below](#customer-sign-in-on-the-web-apps-hostname));
   the customer mail connection is set as in [Customer sign-in](#customer-sign-in).
3. The web app forwards its sign-in form to `HOST.fetch("https://host/api/customer-auth/...")`
   with the browser's `Origin` and its visitor's address, and passes the `Set-Cookie` it gets back
   to the browser unchanged: the cookie is host-only, so it is kept for the web app's hostname. Its
   operation calls go through the typed client with `fetch: (url, init) => env.HOST.fetch(url,
   init)` and `headers: () => forVisitor(request)` from `@composable-os/client`, which forwards
   the customer cookie (and no other) and the visitor's address in `cos-visitor-address`, which
   the host's limits key on (ADR 0940). **Never forward the browser's request headers as they
   came**: a `cos-visitor-address` the browser sent must not reach the host. A web app that sends
   no address is one shared bucket for all its visitors, and the admins are told once a day.
4. **Calls from the browser** (a web block in a page, an Astro site's React island) go to the web
   app's own `operationRoute(request, env, { allow })` (the template's host module): same origin
   only, JSON only, only the operations `allow` names, forwarding the customer's cookie and the
   `Idempotency-Key` and never an `Authorization` header (ADR 0451). In the browser,
   `createCustomerClient({ baseUrl: location.origin })` calls it.

#### Who a customer is, from the company's own server

A company that keeps records of its own (members, bookings) links them to a platform customer by
the address the customer signs in with. `me.get` returns it as `signInEmail` (with
`signInEmailVerified`): the address the emailed code was sent to and verified on. Link by it
alone. `primaryEmail` is the Person's contact address, which staff can change, and is not proof
of anything.

- **A browser on the web app:** the web app's Worker calls `me.get` over the binding with the
  customer's cookie, as in step 3 above.
- **A native app:** the app holds a device session's access token (ADR 0419), not a cookie. When
  it calls the company's own server, it sends that token; the server checks it by calling
  `me.get` on the host's **public HTTPS address** with `Authorization: Bearer <token>`
  (`POST https://<host>/api/v1/op/me.get`, body `{}`), and links by the `signInEmail` it gets
  back. A token that is not a live session answers 401. Do not send the token over the binding:
  the binding takes cookies only and refuses any bearer token (`binding_takes_cookies_only`,
  ADR 0421). The server never stores the token or uses it for anything but this check.

`crm-runner`'s only secrets are the AI ones ([In-app AI](#in-app-ai)). It runs extension code, which calls operations there, so set its
`APPROVAL_FLOOR` var (in `apps/runner/wrangler.jsonc`) to the same value as crm-app's. Shipped
extensions (packs, `packs/`) are installed through `extension.install` on the first request after a
deploy. That request waits for it at most 2 s and then answers; the install carries on, and until it
has finished a call to a pack's tool, object or record answers HTTP 503 (`timeout`,
`details.installing`): try again in a few seconds. Once installed, a new isolate's check is one read
(ADR 0040, amended 2026-11-28). AI (model roles for `codemode:ai`, "Describe a widget", summaries and semantic search) is
described in [In-app AI](#in-app-ai) below.

### Automations

Automations (stage 5, ADR 0130) need these bindings, all declared in the wrangler files and
provisioned by name on deploy:

| Binding | Worker | Purpose |
| --- | --- | --- |
| `AUTOMATION_EVENTS` (queue producer) | crm-app, crm-runner | Committed record changes and approval decisions, queue `crm-automation-events` |
| queue consumer | crm-runner | Starts runs: batches of up to 100, 5 s, 5 retries, then the dead-letter queue `crm-automation-events-dlq` |
| `ROUTINE_DELIVERY` (queue producer) | crm-runner | A routine's messages (ADR 0343), queue `crm-routine-delivery`: ids only |
| queue consumer | crm-app | Delivers each into its owner's assistant thread: batches of up to 10, 5 s, 3 retries, then the dead-letter queue `crm-routine-delivery-dlq` |
| `AUTOMATION_WORKFLOW` | crm-runner | Workflow `crm-automation` (class `AutomationWorkflow`), one instance per run |
| `AUTOMATION_RATE_LIMIT` | crm-runner | Runs per minute per automation (default 60 per 60 s, `namespace_id` 4201); above it the automation auto-pauses and admins are notified |
| cron `* * * * *` | crm-runner | Schedule triggers and the daily date-relative scan |

`create-composable-os` creates the four queues when they are missing; Workflows need no setup. Queues and Workflows are billed per use (see ADR 0130). The kill switch, the automation
timezone and the debounce window are in Settings → Platform → Automation settings; only human admins can engage the
kill switch.

Semantic search (ADR 0154) also consumes these events: the queue consumer embeds the records a
batch changed, so crm-runner gets the `vectorize` binding too (added by the deploy script; see
[In-app AI](#in-app-ai)).

Dashboard widget results are cached for 60 seconds in the Workers Cache API (ADR 0057). The Cache
API does nothing on `*.workers.dev` hostnames, so put crm-app on a custom domain to get the cache;
without it every widget view runs its query.

## A client repo: `cos create`, `cos init`, `cos deploy` (stage 24)

A company's own product lives in its own repository (ADR 0401, ADR 0422): `npm create
composable-os <dir>` starts one from the release's template, `cos init` adopts an existing one in
place. `product.ts` names the platform release the host is deployed from, its packs and its apps.

```sh
npm create composable-os shop -- --label "Shop" [--with-mobile] [--with-tv]
cd shop && pnpm install
CLOUDFLARE_API_TOKEN=... pnpm cos deploy     # checks extensions/ and the apps first, then deploys;
                                             # the database's connection string from
                                             # COS_DATABASE_URL, or asked for, hidden
pnpm cos add web-sign-in                     # copies a block; pnpm cos diff web-sign-in later
pnpm cos diff web-sign-in --accept           # after merging its upstream changes by hand
pnpm cos upgrade                             # moves to a newer platform version; deploys nothing
                                             # (also replaces unedited host modules, and shows the
                                             # diff of edited ones: composable-os.lock.json)
pnpm install && pnpm cos upgrade             # then: install the new versions, and type-check
```

**`cos upgrade` in two steps.** It moves `platform.version`, the generated clients, the skills,
the host modules and every `@composable-os/*` dependency in the root's and each app's
`package.json` to the new version (keeping `^` or `~`; a tarball, path, workspace or override it
cannot safely rewrite is left and named). It never installs, and it type-checks the apps only
against packages installed at the new version: until they are, it says the type check was skipped
and prints the install command for the repo's package manager. Install, then run `cos upgrade`
again: on the version the repo is already on, it type-checks (and checks the host modules again).

`cos deploy` installs (or upgrades, or repairs) the host from the release in `product.ts` with the
product's packs (`COS_PACKS` on the runner) and the org's own extensions, which it checks with
`cos ext check` first, puts in the BLOBS bucket and pins by hash (`COS_ORG_EXTENSIONS`); the runner
installs them as shipped extensions, with no approval. A `menu` in `product.ts` (a bespoke product,
started by `cos product copy gym`, stage 81 step 6) is checked against the release's packs and the
own extensions, put in the BLOBS bucket and pinned by hash on cos-app (`COS_PRODUCT_DEFINITION`);
without one the var is cleared. A failed check, or a type error in an app,
stops it before anything in the account changes. Before the type check it checks each app's
packages are installed (each dependency in its `package.json` found in a `node_modules` up from
the app, and its tsconfig's `extends` resolving); an app whose are not gets one line naming it and
the install to run, from the lockfile nearest it (`mobile: packages not installed. Run: cd mobile
&& npm install`), and the deploy stops with none of its type errors printed. `cos upgrade`'s type
check does the same, and `--no-typecheck` skips both. **An app with its own install (its own
lockfile, like an Expo app outside the workspace) must be installed before `cos deploy`, locally
and in CI**: the root's `pnpm install` does not install it. Then it uploads the built web app with its one
binding, `HOST`, to the host's `ClientApp` entrypoint, and refuses a build with a database, bucket
or KV binding of its own. **What a person does by hand:** the DNS for the web app's custom
hostname (`web.hostname` in `product.ts`), and the gatekeepers' secrets.

**The host is named for the product** (ADR 0422 as amended): a first install of product `shop`
makes `shop-app`, `shop-runner`, `shop-gatekeeper-…`, the `shop` database and `shop-…` resources,
and every screen says the product's `label`. A host deployed before client names keeps the
release's (`crm-app`); nothing deployed is ever renamed (ADR 0193).

**Where its data is stored**: `product.ts`'s `location` (for example `"oc"`, Oceania) is a
location hint sent when the first install creates the host's database and buckets; absent, none
is sent. It is a preference, not a guarantee, and a host that exists is never moved (see
[Where data is stored](#where-data-is-stored)).

### Packs
A release carries every pack in the platform repository (`packs/*`; ADR 0420 as amended), and its
client kit lists them in `packs.json`. `product.ts`'s `packs` chooses which the host installs
(`COS_PACKS`). `cos deploy`, `cos client generate` and `cos upgrade` share one check of them
against `packs.json` only, before anything is written or any call to Cloudflare: a pack the
release does not carry, listed or required by a listed pack (`requires` in `roles.json`), is
refused, naming every such pack and the release (COS-25). A runner told to
install a pack it does not carry fails loudly: it logs it at start-up and its ping fails, so the
host's `/api/health` answers 503 with the reason, and nothing is installed from that list. A CRM
install (`COS_PACKS` `*`) installs the CRM's own packs, as before.

**A pack the product lists is installed in every deployment of it**, at the first boot after a
deploy, and on a later deploy that adds it; its objects, tools and public reads are there with no
admin step. A pack's `optional` (in its `package.json`) applies only to the release product's own
catalogue (`COS_PACKS` `*`), where an admin chooses: the CRM's lifecycle stage. **A product that
drops a pack** stops installing and updating it, and deletes nothing: the pack stays installed
with its records and keeps working at the version it last had. An admin who wants it gone
disables it (Settings → Platform → Installed features, `extension.disable`): its tools stop and its records stay.
No deploy deletes a pack's data.

**Locally,** `pnpm dev` runs the CRM (`COS_PACKS` `*`), with Ticketing, Programs and Content as
optional org extensions an admin installs (`extension.install { id, shipped: true }`, as their
e2e specs do). For a client-shaped host, list the packs:
`COS_DEV_PACKS=ticketing,content pnpm dev`. The local runner then has that `COS_PACKS`, installs
them at boot as a client's host does, and does not deliver them as org extensions: a pack and an
org extension cannot share an id. The CRM's own packs are not installed then unless listed.

### Environments
A product can declare environments (ADR 0450): a staging host and a live host, side by side in one
account, each with its own Workers, database, deployment state, secrets and addresses.

```ts
// product.ts
export const product = defineClientProduct({
  id: "gym",
  label: "Gym",
  platform: { version: "0.3.0", release: "crm", repository: "timoconnellaus/composable-os" },
  packs: ["ticketing"],
  web: { dir: ".", worker: "gym-site", deploy: "own" },
  environments: {
    staging: {
      live: false, // test settings allowed: the fake payment provider
      hostname: "admin.staging.gym.example", // the staff admin's address
      web: { hostname: "staging.gym.example", worker: "gym-site-staging" },
      gatekeepers: {
        "email-send": { ALLOWED_SENDER_DOMAINS: "staging.gym.example" },
        payments: { PAYMENTS_FAKE_PROVIDER: true },
      },
    },
    live: {
      hostname: "admin.gym.example",
      web: { hostname: "gym.example" },
      gatekeepers: {
        "email-send": { ALLOWED_SENDER_DOMAINS: "gym.example", INTERNAL_DOMAINS: "gym.example" },
        payments: {},
      },
    },
  },
});
```

- **Names.** An environment other than `live` is named from the id and its name: `gym-staging-app`,
  `gym-staging-runner`, `gym-staging-gatekeeper-…`, the `gym-staging` database, `gym-staging-…`
  resources, and the web app `<web.worker>-staging`. `live` keeps the names a product without
  environments has (`gym-app`), so a host deployed before environments is the live one. Each name
  can be overridden (`environments.<name>.names`, `.web.worker`); two environments may not share
  one.
- **`cos deploy --env <name>`** deploys that one. With several environments and no `--env` it
  refuses and lists them; with one it deploys it; with none declared it behaves as before, and
  `--env` is refused. Redeploying one never changes the other.
- **Each web app's `HOST`** points at its own environment's host, and each host's
  `CUSTOMER_AUTH_URL` at its own web app, and its `NATIVE_REDIRECT_URIS` at its own app build.
- The fake payment provider's page (`/gatekeeper/payments/fake/pay/*`) belongs only in an
  environment marked `live: false`; `cos deploy` refuses the fake provider anywhere else. Staff are
  invited per environment: an account on staging is not one on live.

**An adopted site** (`web.deploy: "own"`) keeps its own Worker and its own deploy. `cos deploy
--env <name>` deploys that environment's host and prints what the site's Worker config needs
there, for example:

```
Its Worker (gym-site-staging) in its staging environment needs this service binding, now that the host exists:
  "env": { "staging": { "services": [{ "binding": "HOST", "service": "gym-staging-app", "entrypoint": "ClientApp" }] } }
HOST's target is gym-staging-app, entrypoint ClientApp.
```

Wrangler does not carry `services` from the top level into an environment, so each environment of
the site's config names its own `HOST`. **Order matters:** add a binding only after that
environment's host exists. A site that deploys its main branch on every push would otherwise fail
its own deploy, binding to a Worker that is not there. That is why `cos init` never adds `HOST` to
the top level of an adopted site's config: with `--envs staging,live` it writes the binding under
a matching environment of the site's config (shown as a diff, applied with `--yes`), and prints the
rest, to add once that host is deployed.

**Choosing the site's environment at build time.** A Vite or Astro site built with the Cloudflare
Vite plugin picks its wrangler environment when it is built, from `CLOUDFLARE_ENV`, not with
`wrangler deploy --env`: the build writes the resolved config that the deploy then uses. Build
staging with `CLOUDFLARE_ENV=staging pnpm run build && wrangler deploy`, and live with no
`CLOUDFLARE_ENV` (or the name of its environment, if live has one). A staging site built without it
is bound to the live host.

### Customer sign-in on the web app's hostname
For a product with a web app, `cos deploy` sets the host's `CUSTOMER_AUTH_URL` to that
environment's web app origin (`https://<web.hostname>`, else its workers.dev address), and creates
`CUSTOMER_AUTH_SECRET` as a Worker secret on its first deploy: random, different from the staff
secret, never printed and never written to disk or the repository. A later deploy never changes it.
A product with no web app gets neither.

**What `cos deploy` does not do: sending the codes.** Sign-in codes (customers' and staff's, on the
web app and in the mobile app) go out only through the host's mail connection, and only once a
human admin of that environment's host has chosen it and turned on **Send sign-in codes without
review** for it in Settings → People and access → Users and roles. Until then a code request answers `503`
(`sign_in_not_set_up`). It is a human admin's decision, per environment, and no deploy makes it.

**Rotating it** signs every customer out of that environment (their sessions no longer verify):
`pnpm cos deploy --env <name> --rotate-customer-auth-secret`, or by hand
`npx wrangler secret put CUSTOMER_AUTH_SECRET --name <id>-app` with a new random value
(`openssl rand -hex 32`). Do it when the secret may have leaked.

### Staff in the company's mobile app
A pack role (the door role, ADR 0436) can be used from the company's own app (ADR 0451):
`mobile: { dir, roles: ["ticketing.door"] }` in `product.ts` makes `cos client generate` write
`roles/ticketing.door.ts`, a client with only that role's operations, never the whole staff client.
Staff sign in with the template's `staffSession`, by an emailed code or in the system browser.
For the browser, `cos deploy` sets the host's `NATIVE_REDIRECT_URIS` to `<scheme>://staff-sign-in`,
the scheme being `mobile.scheme` (default the product's id; per environment,
`environments.<name>.mobile.scheme`), which the template's `app.config.ts` sets as `expo.scheme`
(an adopted app's `app.json` must match it). The
native sign-in routes the app uses are ADR 0455's (`/api/v1/auth/{customer,staff}/code` and
`/sign-in`, `/api/v1/auth/staff/exchange`, `/api/v1/auth/sign-out`); they answer with tokens and
never a cookie. Staff need an invite with the role first (Settings → People and access → Users and roles).

### The mobile app in the phone app stores
The app's store identity is `mobile.app` in `product.ts` (stage 63, ADR 0900): its name, version,
store ids, icon, splash, colours and listing, per environment where it differs. `pnpm cos app
check` says what a store build still needs; the template's `.github/workflows/app.yml` builds,
signs and sends the app to the stores' testing tracks from the client's own store accounts, behind
protected CI environments a person approves, and records each build in the host
(`cos app record`). `pnpm cos app credentials` lists the secrets a person sets. A person releases
to the public. The runbook is [`docs/app-publishing.md`](app-publishing.md); none of it has been
tried on a real store account yet.

### Gatekeepers and their settings
`product.ts` names the gatekeepers a host installs and their settings, for the whole product
(`gatekeepers`) or per environment (`environments.<name>.gatekeepers`, over the product's), by the
gatekeeper's short name (ADR 0452). Each takes only the settings that gatekeeper declares in the
release; `cos deploy` refuses anything else before any call, and applies them as deploy-time
configuration (the verified release is deployed unchanged). Values the deploy can derive are
derived: payments' `BASE_URL` is `https://<the environment's host>/gatekeeper/payments`.

| Gatekeeper | Settings in `product.ts` | Secrets a person sets |
| --- | --- | --- |
| `email-send` | none since stage 73 step 6: a module of the connections process, not a Worker the release carries; `ALLOWED_SENDER_DOMAINS` and `INTERNAL_DOMAINS` are the process's settings | none: SES is called with the box's role |
| `payments` | none since stage 73 step 4: a module of the connections process, not a Worker the release carries | none: the business's Stripe keys are set on its Payments connection (`setStripeKeys`) and sealed there; see "Stripe (payments), in a client repo" |
| `text` | none since stage 73 step 5: a module of the connections process; `TEXT_PROVIDER` (`fake` only where `live: false`) and `TEXT_SENDER_NUMBER` are the process's settings | the provider's keys, and the fake's `TEXT_FAKE_WEBHOOK_SECRET`, on the process |

Secrets never go in `product.ts`: `cos deploy` refuses one there. After a deploy it names each
missing secret and the command to set it, for example
`npx wrangler secret put STRIPE_SECRET_KEY --name gym-staging-gatekeeper-payments`. It never prints a
value. The fake payment provider, and the fake text provider, are refused in an environment that
is live (`live` itself, any environment not marked `live: false`, or a product without
environments).

#### Sending email (email-send)
Since stage 73 step 6 email sending is a module of the connections process and goes through Amazon
SES in Sydney: the steps below, written for the `cos-gatekeeper-email-send` Worker, hold until
stage 70 deploys a client's host to AWS, where the domain is verified in SES and step 4 is the same.

1. In the Cloudflare dashboard, turn on Email Service for the sending domain (Email → Email
   Sending), and add the DNS records it asks for.
2. In `product.ts`, set `ALLOWED_SENDER_DOMAINS` to that domain and `INTERNAL_DOMAINS` to the org's
   own, and if you want the binding limited to some addresses, `sendEmail.allowedSenderAddresses`.
3. `pnpm cos deploy --env <name>`.
4. As a human admin on the host, Settings → Platform → Integrations: enable email sending, create the org
   connection, then on Settings → People and access → Users and roles choose it as the host's mail and turn on "Send sign-in
   codes without review" (ADR 0456). Staff and customer sign-in codes go out from it, to any
   address; until it is on, sign-in by code says it is not set up. `cos deploy` never does
   this step, in any environment.

#### Stripe (payments), in a client repo
The design is ADR 0429; the platform's own test-mode run is
[payments-stripe-runbook.md](payments-stripe-runbook.md). Since stage 73 step 4 payments is a module
of the connections process on the Node host: the steps below, written for the `cos-gatekeeper-payments`
Worker, hold until stage 70 deploys a client's host to AWS; there the business's keys go on its
Payments connection (`connection.configure`, method `setStripeKeys`), sealed, and the fake provider
is on only on a host of one business with `PAYMENTS_FAKE_PROVIDER` and its own
`PAYMENTS_FAKE_WEBHOOK_SECRET`. In a client repo nothing is hand-edited:
1. Staging first: `payments: { PAYMENTS_FAKE_PROVIDER: true }` in an environment marked
   `live: false` lets people try checkout with no Stripe account. Deploy it. Since stage 32a
   (ADR 0485) the fake is on off localhost only when the gatekeeper has its own
   `FAKE_WEBHOOK_SECRET`: its default secret is public, and with it anyone could report a paid
   order. `cos deploy` generates that secret for an environment that turns the fake on, the first
   time, and keeps it on later deploys; it is never printed or written to the repo, and you never
   set it. A live environment is refused the fake, so it never gets one. Steps 2 to 4 move staging
   on to Stripe's test mode when you want to try the real provider.
2. In Stripe (test mode for staging, live mode for live), create a restricted key with write access
   to Checkout Sessions and Refunds and read access to Payment Intents. Set it on that
   environment's gatekeeper: `npx wrangler secret put STRIPE_SECRET_KEY --name <id>-staging-gatekeeper-payments`.
   For a Stripe Connect connected account, set `STRIPE_ACCOUNT` in `product.ts`.
3. Add a webhook endpoint in Stripe: `https://<the environment's host>/gatekeeper/payments/in/stripe`,
   with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `refund.created`
   and `refund.updated`. Set its signing secret:
   `npx wrangler secret put STRIPE_WEBHOOK_SECRET --name <id>-staging-gatekeeper-payments`.
4. Take `PAYMENTS_FAKE_PROVIDER` out (or set it `false`) and `pnpm cos deploy --env staging`.
5. As an admin on the host, Settings → Platform → Integrations: enable Payments, create the org connection,
   add the resource Payment account → Stripe. Settings → Your business → Order settings: the currency, and under "Sites a
   buyer may come back to" the web app's origin.
6. Then checks 2 to 11 of the platform runbook, on the web app. Repeat 2 to 5 for live with live
   keys, on `<id>-gatekeeper-payments`.
7. Tax at checkout (ADR 0479) stays off until the company has set up Stripe Tax in its own
   account (the runbook's "Tax at checkout" part: the head office address and a registration for
   each place it must collect). Then a human admin turns it on in Settings → Your business → Order settings. A restricted
   key then also needs to create tax locations (for events) and read Checkout Session line items.

### Publishing to npm

The packages a client repo installs (`@composable-os/client`, `sdk`, `product`, `cli`, each
`pack-<id>`, and `create-composable-os`), and the two a product repository writes its products in
(`@composable-os/products` and `@composable-os/demo-data`, stage 92), are built from the release
commit by `scripts/release/npm-packages.ts`; `scripts/release/check-npm-packages.ts` installs them
in a fresh folder, runs `cos create` against the release built in the same run, and type-checks and
builds the result, then makes a fresh product repository and runs `cos product check` and
`cos product test` in it. The release workflow does both and runs `npm publish --dry-run` on every tarball on
each release. It publishes nothing until a person turns it on:

1. Claim the `@composable-os` organisation on npmjs.com, and the unscoped `create-composable-os`
   package name.
2. Publish each package once by hand. npm cannot attach a trusted publisher to a package that
   does not exist yet, so the first version comes from a person's own login: download the
   `npm-packages` artifact of a release run and, in that folder,
   `for t in *.tgz; do npm publish "$t" --access public --tag beta --provenance=false; done`.
   The packages ask for provenance (`publishConfig`), which only the workflow can produce, hence
   `--provenance=false` for this one publish. A new package can take a few minutes to show in the
   registry's listing; a second run answering "cannot publish over the previously published
   versions" means the first one worked.
3. For each package, add the trusted publisher: this repository, workflow `release.yml`, no
   environment, allowed to publish. On npmjs.com (the package's Settings), or with npm 11.15 or
   later: `npm trust github <package> --repo <owner>/<repo> --file release.yml --allow-publish`.
   It asks for two-factor approval in the browser. Publishing then uses GitHub's OIDC token and npm
   provenance; no npm token is created or stored.
4. Set the repository variable `NPM_PUBLISH` to `true` (Settings, Secrets and variables, Actions,
   Variables). The next release's `npm` job publishes the tarballs its `build` job made. Cut a
   release soon after step 3, so the first publish from the workflow follows it.

This was done for this repository on 2026-11-22; `v0.1.0-beta.8` was the first release the
workflow published. A package added later (a new pack) needs steps 2 and 3 once, before the
release that first carries it. The release workflow checks this in its `build` job, before the
release goes public, and stops naming each package that is not on npm yet. `@composable-os/products`
and `@composable-os/demo-data` (stage 92 step 3) are such packages: steps 2 and 3 for each, before
the first release that carries them is published with `NPM_PUBLISH` on.
`scripts/release/test/release-completeness.test.ts` fails when a folder under `packs/` is not
built as an npm package and carried by the bundle, or a folder under `blocks/` or
`packs/*/blocks/` is not a block in the client kit, unless its allow-list there says why.

**Dist-tags.** A beta release publishes with `--tag beta`, a stable one with `--tag latest`; the
workflow never moves a tag otherwise. npm gives a package's first version the `latest` tag too,
whatever `--tag` says, so until the first stable release `latest` stays on the version first
published by hand (`0.1.0-beta.7` for the packages of 2026-11-22, later for a pack added after)
while `beta` follows each beta. That is intended: `latest` is for stable releases. Ask for a beta
by its tag (`npx @composable-os/cli@beta`, `@composable-os/pack-<id>@beta`); a client repo pins
exact versions, so it is not affected.

## Installing: `npx @composable-os/cli install`

Installs a published, verified **release bundle** (ADR 0053, ADR 0160) with the Cloudflare API. No
checkout, no wrangler, no service of ours.

```sh
npx @composable-os/cli install            # the CRM (same as --host crm); or: pnpm dlx @composable-os/cli install
```

The CLI is on npm from `0.1.0-beta.7` (dist-tag `beta`). To run it from a checkout of this
repository instead:

```sh
pnpm install && pnpm --filter create-composable-os build
node packages/create-composable-os/dist/cli.js install    # or upgrade / rollback / status / uninstall
```

Everywhere this guide says `npx @composable-os/cli install`, use `node packages/create-composable-os/dist/cli.js install` for now.
Until the first stable release, `npx @composable-os/cli@beta install` gets the newest beta ("Dist-tags" under
"Publishing to npm" above).

It asks for, in order:

0. **The database's connection string** (`postgres://user:password@host/database`), from
   `COS_DATABASE_URL` or asked hidden; never a flag, which would be kept in shell history and the
   process list (`--database-url` is refused). On Neon, use the connection string of the database's
   direct (not pooled) endpoint: Hyperdrive pools the connections itself. `cos` sends its parts to
   Hyperdrive, which keeps the password, and never prints, logs or stores it.
1. **A Cloudflare API token.** Create one at *My Profile → API Tokens → Create Token → Custom token*
   (or an account-owned token), limited to the account you install into, with these **account**
   permissions:

   | Permission | Why |
   | --- | --- |
   | Workers Scripts: Edit | upload Workers, versions, deployments, secrets, crons, workers.dev |
   | Hyperdrive: Edit | create the `crm` Hyperdrive configuration and point it at your database |
   | Workers R2 Storage: Edit | create the `crm-blobs` bucket |
   | Workers KV Storage: Edit | create the `crm-app-oauth-kv` namespace |
   | Queues: Edit | queues and consumers, once a release declares them |
   | Vectorize: Edit | the `crm-records` index for semantic search (not needed with `--ai off`) |
   | Account Settings: Read | list the account |
   | AI Gateway: Edit | create the deployment's AI Gateway and its custom providers (not needed with `--ai off` or `--ai-gateway off`) |
   | Account API Tokens: Edit | generate the gateway's token (AI Gateway Run and Workers AI Read only), stored as `AI_GATEWAY_TOKEN` |
   | Secrets Store: Edit | only for `--provider-key`: store provider keys in the gateway (BYOK) |

   For a **custom hostname** also add, on that zone, **Zone: Read** and **Workers Routes: Edit**. The
   token is only used by the CLI unless you choose to store it for in-app updates (below). Pass it as
   `--token` or `CLOUDFLARE_API_TOKEN` to skip the prompt.
2. **The account** (asked only when the token sees several).
3. **The hostname:** `workers.dev` (gives `https://crm-app.<subdomain>.workers.dev`) or a hostname on
   one of your zones, e.g. `crm.example.com`, attached as a Worker custom domain.
4. **Sign-in:** Better Auth (email and password), the only adapter.

Then it downloads the newest release on the channel (`--version`, `--channel beta` to choose),
**checks its sha256 against SHA256SUMS and its GitHub build attestation** (and runs
`gh attestation verify` too when the GitHub CLI is installed; `--require-gh` insists), and refuses
a bundle that fails. It creates or finds the Hyperdrive configuration, builds the `host` schema
from the release's baseline (only when it is not there), creates or finds the R2 bucket, KV
namespace, queues and the `crm-records` Vectorize index (with its `object` metadata index),
uploads crm-runner then crm-app with their assets, generates `BETTER_AUTH_SECRET`, sets
`BETTER_AUTH_URL`, and prints the URL. Open `<url>/setup`: sign up (the first account is the admin)
and the setup wizard takes it from there.

Re-running `npx @composable-os/cli install` repairs an install: it changes only what is missing or wrong and keeps
secrets. Non-interactive use (CI):

```sh
npx @composable-os/cli install --yes --token "$CF_TOKEN" --account "$CF_ACCOUNT_ID" \
  --hostname crm.example.com --gatekeepers slack \
  --secret crm-gatekeeper-slack:CLIENT_ID=… --secret crm-gatekeeper-slack:CLIENT_SECRET=…
```

Gatekeepers (integrations, ADR 0169) are optional: add them with `--gatekeepers` (now or on a later
re-run) and enable them in Settings → Platform → Integrations.

`--location oc` asks Cloudflare to create the buckets in Oceania where it can: a preference, not a
guarantee, set at the first install only. Where the database is, is the provider's (choose its
region when you create it). See
[Where data is stored](#where-data-is-stored).

In-app AI is on by default: both Workers get the Workers AI and Vectorize bindings (see
[In-app AI](#in-app-ai)). `--ai off` (or `COS_AI=off`) installs without
them; upgrades keep the choice, and re-running the install with `--ai on` turns it on (the index is
created then). With AI on, every model call goes through an **AI Gateway** that the install
creates for you. `--ai-gateway <id>` picks its id,
`--ai-gateway off` skips it, and `--provider-key deepseek=<key>` stores a provider key in it.
`--model-roles <preset|file|default>` sets this deployment's model roles. This is the Cloudflare
installer, deleted in stage 97; the host itself now calls Bedrock ([In-app AI](#in-app-ai)).
`--ai-admin-token <t>` (or `COS_AI_ADMIN_TOKEN`) stores Settings → Platform → AI's token as crm-app's
`CLOUDFLARE_API_TOKEN`.

## Updates

New releases are listed in **Settings → Platform → Updates** (admins), from the public GitHub Releases of this
repository, with their changelogs. Pick the **channel** there: **stable** (default) or **beta**.

Every update runs the same procedure, whether from the app or the CLI (ADR 0164):

1. **Preflight:** checks runtime extensions against the new extension contract, and lists pending
   migrations, gatekeeper changes and new secrets. A blocker (an incompatible active extension, a
   missing required secret) stops it and says what to do.
2. **A backup first.** Take a backup of the database with its provider just before (a Neon branch
   or snapshot, an RDS snapshot) and confirm it: Settings → Updates asks, and `cos upgrade` takes
   `--backup-taken`. The update is refused without it, its dry run too.
3. Pause automations (the automations kill switch goes on, and goes back off afterwards unless an
   admin had already turned it on), apply every pending core migration in one transaction, create
   every resource the new release declares that the host does not have yet (a database, a bucket, a
   queue, an index: found by name first, named as the host's others are, recorded in its state;
   one it has is never made again, moved or deleted), switch all Workers to the new version,
   smoke-check `/api/health`, resume automations. A re-run after a failure finds what the first run
   made. A Workflow the new release adds is named the same way (`-staging`, a client product's
   prefix) and made when its Worker is switched; one the host already runs under the release's
   name (its own Worker's, from an earlier upgrade) keeps that name and is recorded.
   `cos fleet upgrade` does the same for a host of many clients, before its one upload.
4. If a migration fails, nothing changed: Postgres rolls the whole transaction back. If the switch
   or the smoke check fails, the previous release is redeployed and the migrations are kept (they
   are written to work with the release before them); restore from the backup only if you must.

**From the app (one click):** store a scoped token as the `COS_UPDATE_TOKEN` secret on crm-app (with
the permissions above, including the AI Gateway ones, so updates can add the gateway and its
custom providers): `npx @composable-os/cli install --update-token <token>` (or `--store-update-token` to store
the install token), or `wrangler secret put COS_UPDATE_TOKEN --name crm-app`. Then Settings → Updates →
**Preflight** → **Update**. Only human admins can update; every update is audited and listed under
History.

**From your machine (no stored token):** Settings → Platform → Updates shows the command:

```sh
npx @composable-os/cli upgrade                  # newest release on the deployment's channel
npx @composable-os/cli upgrade --version 1.4.0
npx @composable-os/cli status                   # installed version, channel, available releases, history
```

### Upgrading past the dry-run fix (ADR 0022 amendment, 2026-11-22)

Release note: _A call waiting for approval no longer does anything before it is approved._ Up to
and including v0.1.0-beta.9, the approval queue's dry run ran an extension tool's code, so a tool
an AI assistant, an MCP client, an automation or another extension called, and the policy sent to
review, had already made its changes while it waited. Approving it made them again. The same was
true of an automation's test mode, and of core actions that start automation runs or an update.
From this release nothing runs until a person approves.

After upgrading, check **Approvals**. Migration 0600 marks every extension tool action that was
still pending at upgrade time. The inbox says its changes may already have been made, and that
approving would repeat them. It recommends rejecting it once you have checked the records it names.
Nothing is rejected for you.

### Upgrading past the business-day fix (ADR 0871, 2026-11-24)

Release note: _Dashboards now count days in your business's time zone._ Until this release every
dashboard's "today", "last 7 days", "this month" and the other date ranges started at midnight UTC,
and `:today` in a widget's SQL was the UTC date. They now start at midnight in the time zone set in
Settings → Your business → General (the first-run wizard's), and a day across a change of clocks is 23 or 25
hours. **Every dashboard's figures shift on the day you upgrade** if the business is not on UTC:
nothing in the data changes, only which day each record is counted on. A deployment with no time
zone set keeps UTC.

## Rollback

Settings → Updates → History → **Roll back** on the latest successful update, or:

```sh
npx @composable-os/cli rollback
```

It redeploys the release the update replaced. It restores no data. After an update that applied
migrations, first restore the database from the backup taken before it (on Neon, restore the
branch, or point the install at the branch you made), then confirm it: Settings → Updates asks, and
`cos rollback` takes `--database-restored`. The rollback is refused without it. **Changes made
since the backup are lost.**

## Privacy

There is no telemetry (ADR 0166). The CLI talks only to the Cloudflare API (with your token) and
GitHub Releases; a deployment only reads public GitHub Releases, when an admin opens Settings →
Updates (cached for an hour).

## Where data is stored

On AWS, where everything is kept and which outside services are on is the residency statement in
[docs/deploying-to-aws.md](deploying-to-aws.md#where-data-is). What follows is the Cloudflare
install's, deleted in stage 97.

**The database is where you created it.** Choose its region with the provider (Neon's project
region, RDS's). The Workers that reach it are placed in that region when its host name says which
(Neon, RDS), so each query crosses as little distance as it can.

**By default the installer sends no location hint** for Cloudflare's own stores, and Cloudflare
decides where each lives. A new install can ask for a region instead
([ADR 0580](adr/0580-a-location-hint-on-new-installs.md)):

```sh
npx @composable-os/cli install --location oc      # oc is Oceania
```

or, for a client repo, in `product.ts` (`cos deploy` passes it; an environment may set its own,
or `"none"`):

```ts
export const product = defineClientProduct({ id: "gym", /* … */ location: "oc" });
```

Run interactively, a first install asks (default: none). The values are the ones R2 takes: `wnam`, `enam`, `weur`, `eeur`, `apac`, `oc`. The choice is kept in the deployment state and
shown by `cos status`.

**What it is.** A **location hint**: a preference that Cloudflare follows where it can. It is
**not a guarantee** of where data is kept, and it is **not a promise that data stays in
Australia** (or in any one country). Cloudflare's documentation says so for each store, as read
on 2026-11-23.

**What it covers.**
- **The R2 buckets** (files, attachments, media, the org's extensions): created with
  `locationHint`.
- Only when they are **created**. Cloudflare honours a hint only at creation, so the installer
  sends it then and never to a bucket that exists. A release that adds a bucket
  later creates it, on upgrade, with the hint the install was made with.

**What it does not cover.**
- **KV, queues and Vectorize**: Cloudflare's API offers no location hint for them (KV and queues
  offer only a jurisdiction, below), so none is sent.
- **Durable Objects** (the assistant's threads, the runner's workspace, integrations): Cloudflare
  places each one near the first request that reaches it, and a hint is given in code, object by
  object. The host passes none; a business whose staff and customers are in Australia will
  mostly create them from there, but nothing promises it.
- **The database**: the provider's region, above. The install turns Hyperdrive's query cache off.
- **Logs, analytics, AI Gateway logs** and anything Cloudflare keeps about the account: not
  verified to follow the hint.
- **Model providers** the business chooses for AI: wherever that provider runs.
- **Jurisdictions** (`eu`, `us`, `fedramp`), Cloudflare's hard limits, are a different setting
  and are not offered. There is no Australian jurisdiction.

**An existing install is never moved.** `cos install`, `cos deploy` and `cos upgrade` do nothing
to where data already is: a bucket cannot be moved by a setting. Given a different
`--location` (or a `product.ts` location added later), they say so and carry on. Moving a host's
data is an export into a new install, which no command does.


## In-app AI

Model roles (ADR 0009, ADR 0150), summaries (ADR 0153) and search by meaning (ADR 0154, ADR 0155).
Everything works without AI; each feature then says "AI is not configured". Code asks for a role,
never a model id.

**Models are Amazon Bedrock's** ([stage 71](stages/71-models-vectors-mail-on-aws.md), ADR 1310
decision 23). The host calls Bedrock as the fleet's host role, which stage 70's module allows to
invoke the catalogue's models and profiles, so Bedrock needs no key. `AI_BEDROCK=true` turns it on;
`cos fleet install` and `upgrade` set it. Each model is called by one route, in this order:

1. the Australian inference profile (Sydney and Melbourne), where the model has one;
2. the model on demand in Sydney;
3. the US profile.

APAC and Global profiles are never used: either may send a prompt anywhere. Prompts and replies
pass through the route's region and Bedrock keeps neither (invocation logging is off). Nothing the
host stores leaves Sydney. Settings → AI shows each role's route.

**The shipped defaults** (the record of each choice and its checks is
[docs/research/models-vectors-mail-spike.md](research/models-vectors-mail-spike.md)):

| Role | Model | Route | Fallback |
| --- | --- | --- | --- |
| build, assistant.core, assistant.subagent, review | Amazon Ergo 1.0 | US profile | Amazon Nova Pro |
| summarise, extract, classify, dictation.cleanup | Amazon Ergo 1.0 | US profile | Amazon Nova Lite |
| vision | Amazon Nova Pro | US profile | Amazon Nova Lite |
| embed | Amazon Titan Text Embeddings V2, 512 dimensions | Sydney | none |
| transcribe, speak | AssemblyAI (needs `AI_KEY_ASSEMBLYAI`) | the US | none |

Ergo takes no temperature, and the runner leaves it out of a call to Ergo. `review` shares Ergo
with the assistant, so Settings → AI warns that the policy adjudicator is not independent of it
(ADR 0031) until an admin points `review` at another model.

**Other providers.** OpenAI, Google AI Studio, OpenRouter, DeepSeek, Anthropic and an
OpenAI-compatible endpoint stay available. A role uses one only when the operator sets its key,
per client: `cos client secret set <id> AI_KEY_OPENAI`. A key is never set from Settings, never
stored in the database and never shown. An admin may then point a role at that provider in
Settings → AI, or the operator for every client with `cos fleet install --model-roles` (the
`deepseek-flash` preset, a JSON file or inline JSON in the shape of `AI_MODEL_ROLES`).

**Search by meaning** is pgvector: the table `core_vectors` in each client's schema (migration
1760; `vector(512)`, a cosine HNSW index), made only where the `vector` extension exists (the box's
Postgres image has it). A client's vectors go with its schema, so erase, export and the box's
backups cover them. Vectors are derived data and never moved: a client installed with none is
searchable by text at once, and the backfill queues and embeds every record with no command run.
An embed model of another size is refused.

**Usage and spend** are the host's own count, per role, model and day (migration 1761), priced
from the catalogue. Settings → AI shows them. There is no gateway.

**Where it goes** is in the residency statement: [docs/deploying-to-aws.md](deploying-to-aws.md#where-data-is),
and `residency.get` for one client.

**Variables:**

| Name | Kind | Purpose |
| --- | --- | --- |
| `AI_BEDROCK` | var | `true`: the host calls Bedrock (set by `cos fleet install`), as the fleet's host role from its credentials file (`COS_AWS_CREDENTIALS_FILE`) |
| `COS_AWS_CREDENTIALS_FILE` | var | The fleet's host-role credentials file on the box (stage 70), in place of the box's own role |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` | secret | A developer's run against Bedrock with their own temporary keys (`.dev.vars`). Never on the box |
| `AI_MODEL_ROLES` | var | The deploy layer of the registry: JSON, e.g. `{"summarise":{"provider":"openai","model":"gpt-4.1-mini"}}`. Admin overrides in Settings → AI win over it. On a fleet, `cos fleet install --model-roles` sets it for every client |
| `AI_PROVIDERS` | var | Base URL for `openai-compatible`: `{"openai-compatible":{"baseURL":"https://…/v1"}}` |
| `AI_KEY_OPENAI`, `AI_KEY_GOOGLE`, `AI_KEY_OPENROUTER`, `AI_KEY_DEEPSEEK`, `AI_KEY_ANTHROPIC`, `AI_KEY_CUSTOM` | secret | A provider's key, set by the operator (`cos client secret set`). Never stored in the database |
| `AI_KEY_ASSEMBLYAI` | secret | AssemblyAI's key, for the speech roles `transcribe` and `speak` ([ADR 0351](adr/0351-assistant-model-roles.md)). Voice is off until it is set |
| `TYPESAFE_API_KEY` | secret | The judge's key (Jev, [ADR 0230](adr/0230-jev-as-the-typed-judge.md)). Without it the judge is off. Never stored in the database, logged or returned |
| `JUDGE_PLACEMENTS` | var | The deploy layer of the judge's placement switches, JSON ([ADR 0232](adr/0232-judge-defaults-and-user-decisions.md)). TypeSafe processes in the US, with zero retention only on request: ask for it before turning on placements that send record content for anyone else's data |
| `JUDGE_HOSTED` | var | `true` on a fleet: the judge's record-content placements stay off |
| `COS_BUILD_MONTHLY_USD` | var | The builder's monthly allowance in US dollars, per client on a fleet |
| `AI_FAKE_MODEL` | var | Local development and e2e only (`.dev.vars`): deterministic stand-ins for every role and vectors in memory, with Bedrock off. Never in production |
| `AI_FAKE_VOICE` | var | Local development and e2e only: stand-in speech providers, no key and no network. Never in production |

**Real-model checks.** The search relevance set runs against the real embed model with
`RELEVANCE_REAL=1` and Bedrock keys in the shell (`pnpm --filter @composable-os/core
relevance:real`). The eval harnesses in `evals/` take their default model from the registry's
`assistant.core` role.

## From source

A deployment is installed from a release, never from a checkout: its database is a Hyperdrive
configuration and a schema built from the release's Postgres files, which `cos install` makes.
`pnpm run deploy` (`scripts/deploy.mjs`) refuses since stage 68: the app and the runner it
deployed are not Workers (they run on Node; stage 70 deploys them on AWS). To run your own changes on Cloudflare, tag a release in your fork (the release
workflow builds and attests it, [below](#building-a-release-yourself)) and install it with
`--repo <owner/repo>`.

Check a deployment with `node scripts/smoke-deployment.mjs https://crm-app.<subdomain>.workers.dev`,
which reads `/api/health`, the sign-in page and its static assets and changes nothing.

## Building a release yourself

```sh
node scripts/release/build-release.ts --version 1.2.3 --out release-out
node scripts/release/inspect-bundle.ts release-out/composable-os-crm-1.2.3.tar.gz
# Every product (the CRM and the hosted product), as a tag's release carries them:
node scripts/release/build-release.ts --version 1.2.3 --hosts all --out release-out
```

Releases are built by `.github/workflows/release.yml` on a `vX.Y.Z` / `vX.Y.Z-beta.N` tag, with a
bundle and manifest for every product in `hosts/index.ts` and one `SHA256SUMS`; see
[`scripts/release/README.md`](../scripts/release/README.md).

## A host of many clients (stage 66 steps 7 and 8)

> **On AWS (stage 70).** `cos fleet` and `cos client` now run a fleet on its AWS box
> ([deploying-to-aws.md](deploying-to-aws.md)). The Cloudflare fleet commands this section
> describes (`cos fleet keys`, `--cloudflare`, the operator's Worker) were deleted in stage 70
> step 4; the section stays as the record of the Cloudflare fleet until step 10 rewrites it.

One deployment of the host serving many clients, each with a schema of its own in the fleet's
Postgres database (stage 66, ADRs 0613 to 0619; stage 67, ADR 1101). Live and staging are two
deployments, each with its own Workers, database, registry, queues and keys. Nothing here changes a single-client install. Not yet run on Cloudflare:
every command below is proved locally and against the fake API only, and the fleets moved to AWS before one ran
([A host of many clients on AWS](#a-host-of-many-clients-on-aws-stage-70)).

A fleet is installed as **the hosted product** (`hosts/composable/host.ts`, "Composable OS"),
not the CRM: every `cos fleet` and `cos client` command below takes `--host composable`. It
installs from that product's bundle in a published, attested release
(`composable-os-composable-<version>.tar.gz`, beside the CRM's), so the fleet's Workers are
`composable-app`, `composable-runner`, `composable-operator`,
`composable-front`, `composable-checks` (the checks sandbox, below) and
`composable-gatekeeper-email-send` (staging adds `-staging`). A command without `--host`
looks for the CRM's fleet, finds none, and changes nothing.

```sh
# Every command here is the hosted product's.
P="--host composable"
# Once per environment: the deployment's keys, into a file outside any repository (mode 0600).
cos fleet keys --env staging --out ~/fleet-keys/staging.json
# The fleet's connection string comes from COS_FLEET_DATABASE_URL (or is asked hidden), never a flag.
# The host, its registry (the schema registry), the operator's Worker, cos-front, every fleet
# binding; the zone the domain is on, the callback hostname and clients.<domain> attached.
# --location <hint> is chosen here, at the first install only. --ai off too, except that a re-run
# with --ai on turns AI on later (never off); --model-roles <preset> sets every client's model
# roles (AI_MODEL_ROLES; a client cannot set its own), kept by upgrades (ADR 1003).
cos fleet install --cloudflare $P --env staging --keys-file ~/fleet-keys/staging.json \
  --callback-hostname callback.staging.<fleet domain> --domain staging.<fleet domain> --location oc
# A client: its registry rows, its database made and migrated, its staff (and desk) hostnames
# attached. No upload. Its own domain is recorded unverified, and the DNS records it needs printed.
cos client add gym-a $P --env staging --location oc --desk --web-hostname staging.gym-a.example \
  --product gym --name "Gym A"   # its product, required; --add <pack> for an addition
# Once the client has added them: verified and served by cos-front (refused until Cloudflare says so).
cos client hostname verify gym-a staging.gym-a.example $P --env staging
cos client secret set gym-a GOOGLE_CLIENT_SECRET $P --env staging   # asked for, hidden; sealed
# Its sender domain: added unverified; verify once it is onboarded to Email Sending in this account.
cos client sender add gym-a gym-a.example $P --env staging
cos client sender verify gym-a gym-a.example $P --env staging
# A release across every client, after a backup of the database: staging first, then live.
cos fleet upgrade --cloudflare $P --env staging --keys-file ~/fleet-keys/staging.json --version 1.4.0 --backup-taken
cos fleet upgrade --cloudflare $P --env live --keys-file ~/fleet-keys/live.json --version 1.4.0 --backup-taken
# A leaving client takes its data and its secrets.
cos client export gym-a $P --out ./gym-a-export --leaving
cos client remove gym-a $P                   # export kept 90 days, then erased; id never reused
```

- **A client's product and packs.** A client runs one of the products the release carries
  (`gym`, `crm`; stage 81, ADR 1002): `cos client add` requires `--product <id>` and refuses any
  other id, naming the ones it does carry. Its packs are its product's and its additions
  (`--add <pack>`, repeatable, or `--setting COS_ADDITIONS=offers`): packs the release carries
  that the product does not list, each with every pack it requires (`courses` needs `programs`,
  `bookings` and `content`) in the product or the additions; `cos` says what is missing and adds
  nothing itself. The client's environment derives its packs from the two at every request, so a
  pack a product gains reaches every client of it. An export carries the client's product and
  additions and an import gives the new client the same, checked the same way; an export made
  before exports carried them needs `--product <id>` on the import, and is refused when the
  packs it carried are fewer than the product's plus additions could say. A client added before
  stage 81 keeps the `COS_PACKS` and `COS_PRESET` rows it has until it is moved onto a product
  (below). A pack taken off a client later stays installed with its data: nothing is
  deleted. The packs
  are installed on the client's first staff or customer request, not by `cos client add`: that
  request answers within a few seconds, and a call to a pack answers 503 ("still installing") until
  the install has finished, a few seconds to some tens of seconds for five packs.
- **Its product.** A deployment's state records the product whose release it runs: a command
  given another `--host` (with `--database` or not) is refused before anything is made or
  deleted. A deployment installed before this was recorded is the product whose database it is in
  (`composable`, `composable-staging`: the hosted product), else the CRM's, until its next
  upgrade records it.
- **What a client sees.** Every client of the fleet sees the label "Composable OS": the label is
  one for the whole host until a client's own label is held in the registry (PR #552). The app's
  screens, the host's mail, the messages of its errors and its dashboards' descriptions do not say
  "CRM". **What still says "CRM"**, deliberately (model-facing: changing it is a prompt change and
  part of the staff contract, left for a later change), and the assistant can repeat it to staff:
  - the assistant's instructions (`packages/core/src/assistant/prompt.ts`, `agent-profiles.ts`,
    `loop.ts`) and the AI roles' descriptions (`ai/roles.ts`);
  - the judge's questions (`judge/questions/*.ts`, `judge/placements.ts`), the adjudicator's
    instructions (`adjudicator/review.ts`), the extension review (`extensions/proposal.ts`), the
    summaries (`ai/summaries.ts`), the widget writer (`dashboards/describe.ts`) and the automation
    explainer (`operations/automation.ts`);
  - operations' descriptions (`operations/*.ts`, in the staff contract `packages/core/api/v1/
    staff.json`) and the refusals tools return to the model (`integrations/consent.ts`,
    `outbound.ts`, `outbound-check.ts`, `approvals/queue.ts`).

- **AI on a fleet** ([ADR 1003](adr/1003-deepseek-flash-on-workers-ai-and-a-fleets-model-roles.md))
  is the fleet's, for every client at once. `--ai off` at the first install leaves it off; a
  re-run of `cos fleet install` with `--ai on` turns it on (it is never turned off this way: the
  index and every client's vectors would be left behind). Turning it on makes, in the account:
  - the **Vectorize index** for semantic search (each client's vectors kept apart in it), and the
    **Workers AI binding** on the app and the runner (no Cloudflare permission beyond Workers
    Scripts Edit and Vectorize Edit);
  - the deployment's **AI Gateway** and its own token, as for a single-client install, when the install token has AI Gateway Edit and can make tokens.
    Without them the install still finishes, with a warning: no gateway (and Workers AI over the
    binding, unlogged), or a gateway without its token (Workers AI over the binding *through* the
    gateway, which then logs prompts and replies: ADR 0330). So give the token both or neither.

  **`--model-roles <preset|file|default>`** (on `install`, a re-run included, and on `upgrade`
  with the new release) sets the deployment's `AI_MODEL_ROLES`, which every client inherits:
  a client cannot have its own (`cos client setting` refuses it; per-client AI waits for usage to
  be counted per client). `workers-deepseek-flash` needs no provider key, which a fleet has no way
  to store for every client; `deepseek-flash` would need one. **What it costs**: every client's
  calls are billed to the fleet's account, with no limit per client and no count per client
  (usage is counted per client only on a hosted deployment); the gateway, if any, shows spend per
  role for all clients together. `workers-deepseek-flash` needs the Workers Paid plan.
- **The keys file** holds the root key, the sealing key pair, the binding key and the props key.
  `cos fleet keys` writes it once, refuses a path inside a git working tree, and never prints a
  key; every `cos fleet install` and `upgrade` reads it (the props of the host's bindings are signed
  with the props key). It must be the file the fleet was installed with: `cos` compares it with the
  deployment's sealing public key and a fingerprint of its keys, and refuses any other with nothing
  changed. Losing it means a planned move of every client: keep it as you keep the account's
  token.
- **The operator's Worker** (`<prefix>operator`) is how `cos` reaches clients' databases. Each
  command sets it a fresh random token and replaces it at the end; it answers nobody else. Setting
  the token deploys a new version of the Worker, which takes a few seconds to reach every copy of
  it: a call a copy on the earlier version refuses ("not the operator", before it does anything)
  is tried again for up to a minute, and `cos` says so. `cos uninstall` and `cos rollback` refuse a
  fleet's deployment, as `cos install` and `cos upgrade` do. One command at a time uses it: a second command that needs it (`add`, `export`, `import`, `remove`,
  `fleet upgrade`) is refused, before it changes anything, while another runs. `list`, `secret` and
  `sender` do not use it and are safe to run beside one; `pause` and `resume` are refused while an
  update is unfinished (the update resumes every client it paused at its end). A running command
  keeps its hold alive however long it takes; one that was killed holds it for 30 minutes, and
  `--take-over` takes it sooner, when you know nothing else is running.
- **Every command that removes or overwrites** asks for the client's id (or `--yes`); every command
  takes `--dry-run`; every command that stops part-way is carried on (or, for an update, finished or
  undone) by running it again: `cos client list` shows what is part-way.
- **An update** needs a backup of the database taken with its provider just before
  (`--backup-taken`; refused without it, its dry run too). It pauses every client, migrates each in
  a transaction of its own, uploads the Workers once, checks them at the host's own health address
  (`https://<callback hostname>/api/health`, which answers while clients are paused) and resumes.
  A client whose migration fails is left as it was and stays paused; the others are upgraded. It
  waits for the next release, then `cos client resume <id>`. A client's own extension on a contract
  the new release does not run stops the update before anything changes, and so does a client
  whose product the new release does not carry, or one of whose additions (for a client not yet
  given a product, its `COS_PACKS`) it does not carry (the release's `products.json` and
  `packs.json`, stage 81 step 4): each such client is named. A pack a release's product gains is
  installed for every client of it at that client's next request; a pack it drops is retired, kept
  and updated where installed.
- **Export and import** carry the database, files and secrets, not videos. They also carry the
  client's extension workspace (stage 87 step 11): each of its own extensions' git repository and
  working copy, under `workspace/` in the `--out` folder, so a leaving business takes its source.
  The export reads it while the client is moving; the import writes it into the new client while
  it is paused. `cos install --import` is refused since the move to Postgres: an export cannot yet
  be installed as a single-client deployment. **An import re-stamps
  no video:** each video the imported database names must already be the importing client's (its
  creator `<environment>:<client>`), or not be in this account's Stream at all (named; it does not
  play here). A video with no creator, any other creator, or one whose creator cannot be read
  refuses the import, naming each video and its stamp; the client is left paused, never served,
  and `cos client remove <id>` drops it. Moving a client's videos between deployments is not built
  yet (copying them is issue #525). `cos client import <id> --from <dir>` adds a new client only;
  an existing id is refused, and so is an import while an update is unfinished.
- **What an export's checks catch:** its hashes catch a damaged or cut-short part or file, not a
  folder someone edited on purpose (the manifest is not signed): **import only an export you
  trust**. An import carries rows, not SQL, and checks each extension table's definition against a
  short grammar, but that is no proof an export is harmless (ADR 0618; issue #532).
  `secrets.json` is **unencrypted** JSON (mode 0600) holding the client's session keys and given
  secrets: keep it as a password, and delete it once imported.
- **The fleet's own hostnames** (stage 66 step 8, ADR 0619). `cos fleet install` finds the zone of
  the account that holds `--domain` (or `--zone <name>`); without one it attaches nothing and says
  so. With `--attach custom-domains` (the default) each staff, desk and callback hostname is a
  Workers Custom Domain of the app, put by `cos client add` and removed by `cos client remove`
  (at most 100 a zone). Every client also has its builder's preview hostname,
  `<id>-preview.<domain>` (stage 87 step 2, ADR 1091): the app on the draft's copy of its data,
  signed in only by Build's ticket; `cos client add` attaches it, and `cos client preview <id>`
  gives one to a client added before. With `--attach wildcard` one `*.<domain>` record and route serve them all and
  nothing is attached per client; only when `--domain` is the zone's apex, on a zone used for
  nothing else. `cos client pause` leaves a client's hostnames attached: they answer "being
  updated". A new hostname can take minutes to answer (its DNS and certificate reach Cloudflare's
  edges one by one: about 155 s for the staging check's callback hostname). `cos client add`,
  `import` and `hostname verify` wait until each answers over HTTPS three times running, up to
  15 minutes, and say if one still does not (the command has still succeeded); `--no-wait` skips
  the wait.
- **A client's own domain** (its web hostname) is never under the fleet's registrable domain (no
  Public Suffix listing; client code runs only on the client's own domain). `cos client hostname
  add <id> <hostname>` (or `cos client add --web-hostname`) records it unverified, makes it a
  Cloudflare for SaaS custom hostname on the fleet's zone and prints what the client adds at its
  DNS provider: a CNAME `<hostname>` to `clients.<fleet domain>`, **DNS only (grey cloud)**, and a
  TXT `_cos-client.<hostname>` saying `cos-client=<environment>:<id>` (`cos-client=live:gym-a`). It must be a subdomain (`www.<domain>`):
  a bare domain is refused, and the client redirects it to the subdomain in its own DNS. `cos
  client hostname verify` serves it (a route to cos-front) only once Cloudflare reports the
  hostname and its certificate active (real-time validation, once the CNAME exists; this works for
  a client whose own zone is on Cloudflare, in another account) and the TXT names that client;
  `remove` takes it away. A hostname, and a domain, is one client's. 100 custom hostnames a zone are
  included, then $0.10 a month each. A deployment acts only on the custom hostnames and routes it
  made itself, so a staging fleet on the live fleet's zone never touches live's.
- **A client's staff (and desk) hostname on its own domain** (stage 67 step 13, ADR 0619 amended
  2026-12-09): `cos client add <id> --staff-hostname admin.<its domain> [--desk]`, or for a client
  added before `cos client hostname add <id> admin.<its domain> --surface staff` (`--surface desk`
  for `desk.<its domain>`). Same path and same two records as a web hostname (the CNAME must stay
  **DNS only**: a proxied one carries no WebSockets, which the assistant needs), and `verify` routes
  it to cos-app. Until it is verified `<id>-admin.<fleet domain>` is the client's staff address;
  `verify` makes the own one the address and removes that fallback, and no first admin is named
  before then (a passkey and the session cookies are bound to the hostname they are made on). The
  order: add, the client adds its records, `hostname verify` for the staff hostname (and the desk
  one), then `first-admin`. A desk hostname on the client's own domain needs its staff hostname on
  the same domain.
- **Clients' own domains need Cloudflare for SaaS on the fleet's zone**, which is enabled in the
  dashboard only (the zone's Custom Hostnames page, **Enable**; a payment method on file for a
  non-enterprise zone). Without it `cos fleet install` still installs the fleet and attaches its own
  hostnames, says Cloudflare for SaaS is not enabled, and `cos client hostname add` refuses until it
  is. After enabling it, run `cos fleet install` again to set up `clients.<fleet domain>`.
- **The token's zone permissions** (on the fleet's zone), besides the account's own: Zone Read, DNS
  Write, Workers Routes Edit, and SSL and Certificates Edit (custom hostnames and the fallback
  origin). Workers Custom Domains also need the account's Workers Scripts Edit.
- **cos-front** (`<prefix>front`) answers clients' own domains: today a holding page for a verified
  one, a 404 for anything else. Serving the client's published web app is stage 75.
- **On a host of many clients** a change (any POST, PUT, PATCH or DELETE) is made only from the
  hostname's own pages: a request from another origin is refused, a sibling client's hostname
  included, except a token call, a customer-facing call from the client's own web address or its
  `API_ALLOWED_ORIGINS`, and gatekeeper callbacks. Only `__Host-` cookies are read.
- **Email sending** is the one gatekeeper of a host of many clients: `cos fleet install` installs
  the email-send gatekeeper and `cos fleet upgrade` keeps it (a fleet installed without it gains it
  at its next upgrade); there is no flag for it (ADR 0618, "A fleet's gatekeepers"). It needs no
  secret: Cloudflare Email Service is a binding in the fleet's own account. Its `INTERNAL_DOMAINS`
  is always empty on a fleet. **A client's sign-in mail**, in order:
  1. The operator onboards the client's sending domain to Email Sending in the fleet's account
     (Email → Email Sending in the dashboard); every record it adds must show valid. **The domain
     must be exactly the domain of the From address**: verifying `gym.example` does not allow
     `hello@mail.gym.example`; register `mail.gym.example` itself for that.
  2. The operator runs `cos client sender add <id> <domain>`, then `cos client sender verify <id>
     <domain>`.

  That is all (ADR 0991): within 10 seconds the client's host sends its own mail from
  **`no-reply@<domain>`**, its built-in mail, with no connection for its admin to set up. Its
  sign-in codes go out at once, under the Balanced approval policy and an `APPROVAL_FLOOR` that
  does not review automations' outbound sends ("Customer sign-in" above). Everything else it sends
  from there (staff and practitioner invites, a declined erase request) waits for a person's
  approval each time, as the host's ordinary mail does. Nobody can
  reply to `no-reply@`; Settings → People and access → Users and roles says so. A client wanting an address of its own (one that
  takes replies) connects Email sending with a sender on its verified domain and chooses it as "The
  host's mail" on Settings → People and access → Users and roles; it then turns on "Send sign-in codes without review" for that
  connection itself. Its admin can turn sign-in codes without review off on the built-in mail too.
  Until a domain is verified, a sign-in code request answers 503 `sign_in_not_set_up` and no code
  is made. A client sends only from its own verified domains, never another client's or the fleet's
  own. A pause, an unverify or a removal reaches a running host within 10 seconds (its registry
  check, `REGISTRY_REFRESH_MS`); from then nothing is sent for that client while it is paused (a
  send queued before may still be approved once it is resumed), and nothing ever after it is
  removed.
- **A client's first day, in order** (stage 66 step 9; ADR 0618, "The first client's day one").
  Written for the Cloudflare fleet's workflow, deleted in stage 70 step 4; on AWS the same
  steps are `cos client` commands run from the owner's machine ([A host of many clients on
  AWS](#a-host-of-many-clients-on-aws-stage-70)), and this list's rewrite is stage 70 step 10.
  Nothing that could make a client's first account is ever in a command's text: only a hash. Each step names the workflow's inputs; each runs first as a dry run
  (`dry_run` true, the default), then with `dry_run` false and the `confirm` it names.
  1. **The owner makes the setup token, on his own machine** (no Cloudflare token needed; refused
     in CI, and never offered by the workflow):
     ```sh
     cos client first-admin-token --staff-hostname gyma-admin.<fleet domain>
     ```
     It prints the link (`https://gyma-admin.<fleet domain>/sign-in#first-admin=<token>`) and the
     token's SHA-256. He keeps the link and gives the workflow only the hash.
  2. **The owner stores the admin's address** as a secret of the fleet's environment (`fleet` for
     staging, `fleet-live` for live), named `CLIENT_<ID>_ADMIN_EMAIL`: `CLIENT_GYMA_ADMIN_EMAIL`.
     It is never a workflow input: a public repository's runs keep their inputs. A client id with
     a hyphen cannot be named so (a secret's name has none), so the workflow refuses a first admin
     for one, as it refuses `client-secret-set`: give a client that will have one an id without.
  3. **The workflow adds the client with its packs, label and first admin**: `command=client-add`,
     `client=gyma`, `location=oc`, `settings=COS_PRODUCT=<gym|crm>` (required; with
     `COS_ADDITIONS=<pack,pack…>` for additions), `label=Gym A` (its `--name`),
     `admin_token_sha256=<sha256>` (a hash given names the first admin; without the secret the run
     is refused before `cos`, naming it); for real, `dry_run=false` (no `confirm`). It runs
     ```sh
     cos client add gyma --location oc --setting COS_PRODUCT=gym --name "Gym A" \
       --admin <address> --admin-token-sha256 <sha256> --env staging
     ```
     and waits (up to 15 minutes) for the client's new staff hostname to answer. It prints
     neither a token, a link nor the address: only that the first admin is stored, and until when
     (72 hours). The address is cut from the run's log and shown redacted (`o***@g***`) in its
     summary. If the staff hostname still does not answer after the wait, the run's summary says so
     first: do not send the link until a `client-list` or `hostname-verify` run shows it answering.
     A new hash replaces the last: `command=client-first-admin`, `client`, `admin_token_sha256`
     (the address is the same secret), and for real `confirm=gyma`
     (`cos client first-admin gyma --email <address> --token-sha256 <sha256>`).
  4. **The owner sends the link to the client's admin himself.** Only that address, with that
     link, by password sign-up, before it expires, makes the client's first account, which is its
     admin. With no admin named, nobody can. The link does nothing once the client has an account;
     `first-admin` cannot tell whether it has one (the people are in the client's database, which
     these registry commands do not open), so naming one again then is harmless and does nothing.
  5. **The admin signs up** at the link, then sets up mail in the app (the sign-in mail steps
     above: the operator's `command=sender-add` with `client` and `sender_domain`, then
     `command=sender-verify` with the same and, for real, `confirm=gyma`; then Settings →
     Integrations and Settings → People and access → Users and roles).
  6. **Additions, origins and redirects** (`cos client setting`, below): `command=client-setting-set`
     with `client`, `setting_name` and `setting_value`. `COS_ADDITIONS` (only wider) is confirmed by
     `confirm=gyma`; `API_ALLOWED_ORIGINS`, `NATIVE_REDIRECT_URIS` and `APPROVAL_EXPIRY_DAYS`,
     identity and approval settings, only by `confirm=gyma:<NAME>`, after a dry run that shows
     the exact value. `command=client-setting-list` shows them (never the admin's address).

  `--print-link` (cos makes the token and prints the link once) is for a self-hosted operator at a
  terminal, and is refused when `CI` or `GITHUB_ACTIONS` is set. `cos client setting list` shows
  the first admin as set, with its expiry, and its address only with `--show-email`. A
  single-client install is as before: its installer signs up at `/setup` right after the deploy.
- **A running client's settings** (`cos client setting list|set|unset <id> [NAME] [value]`, and
  `cos client add --setting NAME=VALUE`): only `COS_PRODUCT` (at add; later by `cos client
  product set`), `COS_ADDITIONS`, `COS_CLIENT_NAME`, `COS_BUILD_MONTHLY_USD`,
  `API_ALLOWED_ORIGINS`, `NATIVE_REDIRECT_URIS` and `APPROVAL_EXPIRY_DAYS`, each value checked
  before it is written; replacing or removing one asks for the client's id (or `--yes`). Every other
  setting is refused, at `add` too, with the reason: the deployment's value applies
  (`APPROVAL_FLOOR`, `IDENTITY_PROVIDER`, the AI settings), its own command writes it
  (`COS_FIRST_ADMIN`; `COS_ORG_EXTENSIONS`, the client repository's deploy), it is the product's
  (`COS_PACKS`, `COS_PRESET`), or it is never right
  on a fleet (`AUTH_ALLOW_SIGNUP`). The registry's own write holds the same list. A change reaches
  a running host within 10 seconds (its registry refresh).
  - **`COS_ADDITIONS` is an explicit list and only widens**: never unset, none of the client's
    own additions taken out (a pack taken out stays installed and is no longer updated by a
    release); every pack must be one the installed release carries and not one the product
    lists, with the packs it requires in the product or the additions. The host
    installs a newly listed pack, its objects and migrations, at the client's next staff or API
    request, as it installs a new release's packs; its customer and public tools are open from
    then on, its routine email off until the client's admin turns it on. An entry
    `<pack>:<part>` turns on a switchable part of a pack the client has (stage 91 step 4): one the
    release declares (`roles.json`'s `parts`) and the product does not turn on already. It is
    taken out no more than a pack is: an addition turns a part on, never off.
  - **`API_ALLOWED_ORIGINS`**: https origins only, the client's own sites, and none under the
    fleet's registrable domain (the client's own staff hostname included: a hostname there is
    another client's or the fleet's, and the host drops every such origin anyway).
  - **`NATIVE_REDIRECT_URIS`**: the client's app's `<scheme>://staff-sign-in` (the scheme its
    product.ts names for the environment, `nativeRedirectUri`), cos's own
    `http://127.0.0.1/cos-sign-in`, or an https address on one of the client's own hostnames.
  ```sh
  cos client setting set gym-a COS_ADDITIONS offers --env staging --yes
  cos client setting set gym-a API_ALLOWED_ORIGINS https://www.gym-a.example --env staging
  cos client setting set gym-a NATIVE_REDIRECT_URIS gyma://staff-sign-in,http://127.0.0.1/cos-sign-in --env staging
  ```
- **Moving a client onto a product** (`cos client product set <id> <product> [--dry-run]`, stage
  81 step 5): for a client added before products, which has its own `COS_PACKS` and `COS_PRESET`
  rows. It prints the client's packs, menu and name before and after. The packs it has beyond the
  product's become its additions, and it refuses when anything the client sees would change: a
  pack of the product the client has not got (it would be installed), or a menu other than the
  one it follows. Run for real (the client's id to confirm, or `--yes`), it writes `COS_PRODUCT`
  and `COS_ADDITIONS` and removes `COS_PACKS` and `COS_PRESET` in one registry write. From the
  workflow: `command=client-product-set`, `client`, `product`, a dry run first, then
  `dry_run=false` with `confirm=<client id>`.
  ```sh
  cos client product set gyma gym --env staging --dry-run
  cos client product set gyma gym --env staging
  ```
- **The builder's monthly allowance** (`COS_BUILD_MONTHLY_USD`, stage 87 step 7): what a client's
  builder (model role `build`) may cost in a calendar month (UTC), in US dollars from 0 to 10000,
  priced at the role's model's peak rates from the client's own usage rows. None set: the host
  definition's `buildMonthlyUsd` (20). At the limit the builder takes no turn until the 1st;
  `build.usage` shows a business's admins where it stands, and nothing they can call changes it.
- **A client's own name** (`COS_CLIENT_NAME`, `--name` at add or the setting; `--label`, its
  old flag, is accepted for one release, and migration 1590 renames the old `COS_PRODUCT_LABEL`
  rows): its staff screens, its sign-in page and every mail it sends name it so, never the
  fleet's product or another client's. Without one, the deployment's own label.
- **A client's menu** is its product's (stage 79, ADR 1000; stage 81): the host reads the
  product per request from the client's scope, never another client's. A client added before
  stage 81 reads its `COS_PRESET` row until it is moved. A single-client deployment takes its
  `COS_PRODUCT` var (`COS_PRESET`, its old name, still read), else its host's `defaultProduct`
  (`crm` for the CRM), and `COS_PACKS="*"` installs that product's packs. A client repository's
  deployment with a bespoke product takes the one `COS_PRODUCT_DEFINITION` pins.
- **Routine mail's reply address** is the client's admin's (Settings → Your business → Routine email, "Replies"):
  routine email (a booking's confirmation, a reminder) carries it as its Reply-To and still goes on
  its own. A Reply-To from anywhere else makes an email an ordinary send that waits for a person;
  sign-in codes never carry one.
- **Videos (Stream) on a fleet** use the operator's one Stream account for every client. The
  host keeps each client's part apart (ADR 0617): every upload and copy is stamped with the client
  as its creator; every call for a video (its details, securing it, captions, deleting it) and
  every playback token is refused unless Stream says this client made it; every video needs a
  signed URL, and a token names one video; nothing lists the account's videos. `cos fleet install`
  takes the account's settings (the [Stream runbook](stream-runbook.md), steps 1 and 2, says how
  to make the token and the signing key):
  ```sh
  cos fleet install --env staging --keys-file ~/fleet-keys/staging.json … \
    --stream-account-id <account id> --stream-customer-code <code> \
    --stream-signing-key-id <key id> \
    --stream-token-file "$RUNNER_TEMP/stream-token" --stream-jwk-file "$RUNNER_TEMP/stream-jwk"
  ```
  The three ids are kept in the deployment's state, so every later upload (`cos fleet upgrade`
  too) sets them again; the token and the key become the app Worker's secrets, which every later
  upload keeps (`keep_bindings`). The five go together, are checked (ids as 32 hex characters, the
  key a private RSA JWK), and nothing of the token or the key is printed. A re-run with them
  replaces them. They are the operator's, never a client's: `cos client secret` does not take them.
- **Payments, text, inbound webhooks and email receiving** are off for every client of a host of
  many clients until their gatekeepers are made per client (ADR 0616). A client's Stripe keys can
  already be stored (`cos client secret set <id> STRIPE_SECRET_KEY`), unused until then.

### The checks sandbox on a fleet

The builder runs a business's extension tests and the screen lint in a container with no network
(stage 87 step 4, [ADR 1092](adr/1092-the-checks-sandbox.md)). On a host of many clients
`cos fleet install` and `cos fleet upgrade` deploy it like the fleet's other Workers:
`composable-checks` (staging: `composable-checks-staging`) holds the container, and the engine
makes its container application `composable-checks-checkscontainer` (staging:
`composable-checks-staging-checkscontainer`) with the release's image, then binds the runner to it
(`CHECKS_SANDBOX`). An upgrade of a fleet installed before it makes all three. A later release
rolls the new image out to every container at once. A single-client install has no sandbox: Build
says the tests did not run.

Until the image is pushed and the token may use Containers, a fleet runs without it rather than
failing: `composable-checks` is deployed with no container, the runner is not bound to it (Build
says the tests did not run), and the install or upgrade logs one line saying which is missing,
`this release has no container image` or `the token may not use Containers (HTTP 403)`. Set that
up (below), then upgrade to a release made after it: the upgrade adds the application and the
binding.

- **The image** is the release's, in the fleet account's own registry:
  `registry.cloudflare.com/<account id>/composable-checks:<version>`. `release.yml` builds it from
  the tag's tracked files, tests it with no network, and pushes it (job "Push the checks sandbox
  image", `scripts/release/push-checks-image.ts`) before it builds the release, whose manifest
  names the image only when it was pushed. A release made before the push was set up names none.
- **Setting up the push, once** (the owner, in the repository's settings): an environment named
  `checks-image` with three secrets. `CHECKS_IMAGE_CLOUDFLARE_API_TOKEN` is an account API token on
  the fleet's account with **Containers: Edit** and nothing else. `CHECKS_IMAGE_CLOUDFLARE_ACCOUNT_ID`
  is that account's id. `CHECKS_IMAGE_ENVIRONMENT` is the word `checks-image`, as the staging check's
  marker is. A release before that is published as before, with a notice that nothing was pushed,
  and names no image, so pushing its image later does not give it the sandbox: the next release
  does. (`node scripts/release/push-checks-image.ts --version <version>`, with
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, from a checkout of its tag with Docker
  running, pushes one by hand.)
- **The fleet's own token** (`FLEET_CLOUDFLARE_API_TOKEN`, used by `cos fleet install|upgrade` and
  the staging check) also needs **Containers: Edit**: the engine makes and rolls out the container
  application with it, and the staging check pushes and deletes its throwaway image. Without it
  the fleet runs without the sandbox, as above, and the staging check's push fails without
  failing the check.
- **A check's time from a cold container.** Each run's times are in the runner's log, one line:
  `checks sandbox: 1 extension(s), cold container ready in 8421 ms, checks 5230 ms, total 14012 ms`
  (`cold` when the container was started for it, `warm` when it was running). The container sleeps
  after ten idle minutes. To measure one on staging:

  ```sh
  # Terminal 1: the staging runner's log, only the sandbox's lines.
  npx wrangler tail composable-runner-staging --format pretty --search "checks sandbox"
  # Then, with no check for ten minutes on that client: in its Build, with an extension in the
  # draft, press Check again. The line says cold, and how long the container took to be ready.
  # Press it again at once for the warm time.
  ```

## A host of many clients on AWS (stage 70)

The fleets run on AWS (ADR 1310); the Cloudflare fleet's workflows (*Fleet operate*, the fleet
staging check) and the operator's Worker are deleted (stage 70 step 4). `cos fleet` and `cos
client` run from the owner's machine with the deployer's keys in the environment (`eval "$(aws
configure export-credentials --profile <profile> --format env)"`), each command through SSM on the
fleet's box. What each command does, what the module must give and what `cos` says when it is
missing: [Deploying to AWS](deploying-to-aws.md) ("What a deploy does", "Clients, rollback and
status").

## Manual end-to-end run (needs a human)

Stage 8 acceptance criterion 8. **Status: not yet run; needs a human with a Cloudflare account.**
Save a screenshot of each numbered step to `docs/stages/assets/stage-8-manual/NN-name.png`.

1. Create an API token with the permissions in [Installing](#installing-npx-composable-oscli-install).
2. `npx @composable-os/cli install` and answer the prompts (workers.dev, Better Auth). Screenshot the summary. (`01-install.png`)
3. Open the printed URL, sign up; the setup wizard opens. Walk every step: organisation (name, logo,
   currency, timezone), AI (check it states the deployment's real models and any missing key), a
   policy preset, skip connect, install sample data. (`02-wizard-*.png`)
4. Check People and Organisations show the "(sample)" records; remove them from Settings → Your business → General. (`03-sample.png`)
5. Connect Claude over MCP (`docs/mcp.md`) and create a person from Claude. (`04-mcp.png`)
6. Settings → Platform → Updates: version, channel, changelog; switch to beta and back. (`05-updates.png`)
7. When a newer release exists: Preflight, then `npx @composable-os/cli upgrade` (no stored token). (`06-upgrade-cli.png`)
8. Store a token (`npx @composable-os/cli install --update-token …`), then update or roll back from Settings →
   Updates. (`07-update-app.png`, `08-rollback.png`)
9. `npx @composable-os/cli status`. (`09-status.png`)
10. Tear down: `npx @composable-os/cli uninstall`.

The automated equivalent in a dedicated test account is `.github/workflows/install-test.yml`
(ADR 0168); create its secrets with `bash scripts/setup-ci-cloudflare.sh`.
