---
title: "The cos command"
description: "Every command of the cos CLI, as its own help gives them."
editUrl: false
---

`cos` is the one command for a company's own repository and for installing a product with no repository. This page is its `--help`, read from `packages/create-composable-os/src/main.ts`.

```text
cos: the Composable OS command. One command for a company's own repository and for
installing a product with no repository.
```

## A client repo (stage 24)

```text
  cos create <dir> [--label <name>] [--with-mobile] [--with-tv] [--version x.y.z]
                                         a new client repo from the release's template (also
                                         `npm create composable-os <dir>`)
  cos init [--web <dir>] [--mobile <dir>] [--id <id>] [--label <name>] [--packs <list>]
           [--envs staging,live] [--yes]
                                         adopt the repo you are in: adds product.ts, skills/, each
                                         app's typed client and host module and the rules in
                                         AGENTS.md; shows a diff of every change to a file that
                                         exists and applies it with --yes. The id and label default
                                         to the folder's name; an adopted web app keeps its Worker
                                         and deploys itself (web.deploy "own"); --envs declares
                                         environments and binds HOST under the site's own ones
  cos deploy [--env <name>]              the host from the release in product.ts, with its packs and
                                         the org's own extensions (checked first), then the web app;
                                         with environments in product.ts, the one --env names
                                         (--rotate-customer-auth-secret: a new customer secret,
                                         which signs every customer out)
  cos upgrade [--version X.Y.Z]          in a client repo: move product.ts to a newer platform
                                         version, regenerate the client, replace skills/, report type
                                         errors; deploys nothing
  cos add <block> [--replace], cos diff <block> [--accept]
                                         copy a block from the release; show its upstream changes
                                         (--replace: the release's copy in place of yours, --yes
                                         when you edited it;
                                         --accept: record them as merged by hand)
                                         (cos add with no block lists them, with their skins)
  cos product copy <product>             in a client repo: a bespoke product started from one the
                                         repo's release ships (its client kit's products.json):
                                         its menu written into product.ts, to change freely,
                                         and its packs listed;
                                         cos deploy checks the menu and pins it by hash
  cos client generate                    in a client repo: each app's typed client, again (and
                                         the mobile app's brand.ts and the TV app's tv.properties
                                         from product.ts)
  cos app check                          the mobile app before a store build: ids, icon, listing,
                                         nothing online bought in it, "Delete my account", no key
                                         file in the repo (stage 63, docs/app-publishing.md); the
                                         TV app before a build: its id, its desk, tv.properties
  cos app credentials [--check --for ios|android|record]
                                         the app workflow's secrets and how a person sets each;
                                         never a value (--check: fail on any one missing)
  cos app build-info [--env <name>] [--json]
                                         the next build number (the host's records) and the API
                                         version of the app's generated client
  cos app record [--env <name>] --platform ios,android --build <n> [--commit <sha>]
                                         record the builds a run sent to the testing tracks
  cos app upload --platform android [--env <name>] --file <app.aab> [--listing] [--draft]
                                         the Android build to the store's internal testing track;
                                         nothing is released to the public
  cos content import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes]
                                         load posts and their pictures into the host as you,
                                         signed in for the run (by code with --email, else in the
                                         browser); checks everything first and writes nothing on a
                                         problem; a re-run creates nothing twice; --publish
                                         publishes (or schedules) them with their own dates
                                         (docs/importing.md)
  cos courses import <folder> --host <url> [--email <you>] [--dry-run] [--publish] [--yes]
                     [--wait <minutes>]
                                         load courses, bundles, their videos (to Stream) and the
                                         students' access, completions and lesson progress from an
                                         old course platform, as you; checks first, uploads nothing
                                         twice on a re-run, keeps a student's own progress
                                         (docs/importing.md)
  cos subscriptions offers import <offers.csv> --host <url> --plan <object>[:<id>]
                     [--email <you>] [--dry-run] [--invite] [--reissue]
                                         continuation offers for people subscribed on another
                                         platform (email, paid-up date): each signs in and
                                         subscribes again, free until that date; people come
                                         first, none is created; --invite lets them sign in under
                                         any sign-up setting; --reissue gives an address staff
                                         withdrew a fresh offer (docs/importing.md)
  cos subscriptions offers report --host <url> [--status taken] [--out <file.csv>]
                                         who has taken their offer and when they are charged from,
                                         so you end exactly those old subscriptions
  cos rostering import <roster.csv> --host <url> [--email <you>] [--apply]
                                         duties and who works them (weekly patterns, one-off
                                         shifts); the host checks every date for someone on two
                                         shifts at once and names it; a dry run unless --apply;
                                         staff are invited first, never made (docs/importing.md)
  cos jobs import <folder> --host <url> [--email <you>] [--apply]
                                         a trade business's customers, sites, open jobs and visits
                                         already booked, from a folder of CSV files; checked whole
                                         before sign-in; nobody is emailed, texted or invited; a
                                         dry run unless --apply (docs/importing.md)
```

## Reviewing the running app (stage 105; local development and staging only)

```text
  cos review start|stop [--host <url>]   open or close a review in this checkout; the host is the
                                         local dev server unless --host names a staging client
  cos review wait|list|show|move|reply|ask
                                         the reviewer's comments, as an agent: wait for what is
                                         new, read one with its thread and its picture (saved in
                                         .cos/review/pictures/), move it to seen, working or
                                         fixed, reply, or ask the reviewer (cos review --help)
  cos review hooks install|uninstall     Claude Code hooks: new comments after each tool call, and
                                         a Stop hook that waits for the next one
```

## Installing a product with no client repo

```text
  cos install [options]                  install, or repair an existing install (idempotent);
                                         on Postgres, its connection string from COS_DATABASE_URL
                                         (or asked, hidden)
  cos upgrade [--version X.Y.Z]          update to a newer release (preflight, migrate,
                                         switch all Workers, smoke check; rolls back on failure);
                                         after the provider's backup (--backup-taken)
  cos rollback                           redeploy the previous release; after migrations, only
                                         once the database is restored (--database-restored)
  cos status                             installed version, channel, URL and available releases
  cos uninstall                          delete the Workers, bucket, namespace and Hyperdrive
                                         configuration (asks), never the database itself
  cos ext check <dir> | test <dir>       in a checkout of the repository: check an extension with
                                         the checks the host runs (installed in Postgres in PGlite,
                                         in memory), and run its tests
  cos client generate --out <dir>        in a checkout: write a product's typed client (customer.ts
                                         and staff.ts) from its registry; see cos client --help
```

## A product repository (stage 92; a group of products deployed together, built like a client repo)

```text
  cos product check [--bundle-dir <dir> [--unverified]]
                                         each product in products/catalogue.ts against the
                                         catalog.json of the platform version platform.json pins
                                         (what a product may name), products/released.json, its
                                         demo's setup keys and its scenarios; no build
  cos product test [--platform-source <dir>] [--host <id>]
                                         the platform's source at the commit that version's
                                         manifest names (checked against SHA256SUMS and its
                                         attestation, cached by commit), and every product's
                                         product test and scenarios run on its runner, with
                                         Postgres and S3 (scripts/postgres.mjs, scripts/s3.mjs)
  cos release build --version <x.y.z> [--out release-out] [--platform-source <dir>]
                    [--repository <owner/repo>] [--commit <sha>]
                    [--image ghcr.io/<owner>/<name> [--push-image]]
                                         --image: the host image built first (linux/arm64 and
                                         amd64) and named by digest in the manifest; pushed only
                                         with --push-image (the release workflow, with its token)
                                         the repository's host, with its products, built from that
                                         source twice and the hashes compared; the manifest names
                                         the platform version and commit (--platform-source: an
                                         unreleased platform's checkout, as the platform's CI runs)
```

## A host of many clients on AWS (stage 70; docs/deploying-to-aws.md, cos fleet --help)

```text
  cos fleet install --env <live|staging> --domain <d> --callback-hostname <h> [--version x.y.z]
  cos fleet upgrade --env <e> [--version x.y.z] [--again]
  cos fleet rollback --env <e> [--yes], cos fleet status --env <e>
  cos fleet check --env <e> [--client <id>] [--no-conformance]
                                         a release on the fleet's box through SSM, from the
                                         module's /<name>/deployment; AWS keys from the
                                         environment
  cos client add <id> --product <id> [--add <pack>]… [--name n] [--env e]
                                         a client running a product: its registry rows, its
                                         schema, its sandbox function and its sender
  cos client hostname add|verify|remove|list, sender add|verify|unverify|remove,
  cos client pause|resume|list|remove, secret set|remove, setting list|set|unset,
  cos client export, product set, preview, first-admin, first-admin-token
                                         each over SSM; cos fleet --help gives every flag
  Each asks for the client's id before removing or overwriting (or --yes); a re-run after a
  failure carries on where it stopped.
```

## Options

```text
  --token <t>            Cloudflare API token (or CLOUDFLARE_API_TOKEN). Needs, on the account:
                         Workers Scripts Edit, Hyperdrive Edit, Workers R2 Storage Edit, Workers
                         KV Storage Edit, Queues Edit, Vectorize Edit, Account Settings Read; with AI
                         on, AI Gateway Edit, Account API Tokens Edit (to generate the gateway's
                         token) and Secrets Store Edit (for --provider-key); and for a custom
                         hostname, Zone Read + Workers Routes Edit on that zone.
  --account <id>         account id (or CLOUDFLARE_ACCOUNT_ID); asked when the token sees several
  --version <x.y.z>      release to install or upgrade to (default: newest on the channel)
  --channel <c>          stable (default) or beta
  --hostname <h>         "workers.dev" (default) or a hostname on one of your zones
  --zone <name>          the zone of a custom hostname (default: inferred from it)
  --location <hint>      a location hint for the R2 buckets a first install
                         creates: none (default), or wnam, enam, weur, eeur, apac, oc
                         (oc is Oceania). A preference Cloudflare follows where it can, not a
                         guarantee; KV, queues and Vectorize take none. An existing install is
                         never moved (docs/deploying.md "Where data is stored")
  --gatekeepers <list>   optional gatekeeper Workers to install, e.g. google,email-send
  --ai <on|off>          in-app AI: Workers AI and the demo-records Vectorize index (default on,
                         or COS_AI). Off: AI features say "AI is not configured". Upgrades keep
                         the choice; re-run install with --ai to change it
  --ai-gateway <id|off>  AI Gateway every model call goes through (default: one named after the
                         install, e.g. crm, created with logging and authentication on and its
                         token, with AI Gateway Run and Workers AI Read, stored as
                         AI_GATEWAY_TOKEN). Workers AI then goes through it over REST with
                         prompt and response logging off. off: call Workers AI directly over
                         the binding
  --provider-key P=KEY   store a provider key in the gateway as BYOK (repeatable), e.g.
                         deepseek=… or openai=… (a custom provider by its slug; typesafe=… is
                         the judge's key, Jev, and sets JUDGE_BYOK). Never logged.
                         Keys can also be added later in Settings → AI
  --model-roles <m>      this deployment's model roles (the AI_MODEL_ROLES layer): a preset
                         (deepseek-flash), a JSON file, inline JSON, or
                         default (the shipped Workers AI roles). Kept by upgrades; Settings → AI
                         overrides still win
  --ai-admin-token <t>   Settings → AI's token (or COS_AI_ADMIN_TOKEN), stored on demo-app as
                         CLOUDFLARE_API_TOKEN; permissions in docs/deploying.md "In-app AI"
  --secret NAME=VALUE    a secret to set (repeatable); WORKER:NAME=VALUE for a gatekeeper's
  --update-token <t>     store a scoped token so Settings → Updates can update in place
  --store-update-token   store --token itself for one-click updates
  --host <id>         the product to install (default crm; one of crm, composable, fixture)
  --host-file <f>     instead, the staging check's throwaway product, defined in a JSON file
                         (id cosstg-…, every name starting with it), for a release built for it
  --repo <owner/repo>    where releases come from (default: the product's own repository)
  --no-gh                skip `gh attestation verify` even if gh is installed
  --require-gh           fail unless `gh attestation verify` passes (full Sigstore check)
  --checksums-only       a release of a private repository (a fleet's, stage 92): every file checked
                         against SHA256SUMS, no build attestation; only inside that repository's
                         own GitHub Actions run (GITHUB_REPOSITORY), with its token in GITHUB_TOKEN
  --wait                 after install, wait until /api/health answers
  COS_DATABASE_URL       the Postgres connection string (postgres://user:password@host/db),
                         an environment variable or asked hidden, never a flag (a flag is kept in
                         shell history and process lists; --database-url is refused). Hyperdrive
                         keeps the password; cos never prints, logs or stores it
  --backup-taken         cos upgrade: you took a backup of the database with its
                         provider (a Neon branch or snapshot) just before; refused without it
  --database-restored    cos rollback, when the update applied migrations: you
                         restored the database from that backup first
  --bundle-dir <dir>     use composable-os-<product>-<version>.tar.gz and SHA256SUMS from <dir> instead of downloading
                         (still verified against its build attestation)
  --yes                  don't ask; fail on anything that would need an answer
  -h, --help

Nothing is sent anywhere except the Cloudflare API and GitHub Releases. No telemetry.
```
