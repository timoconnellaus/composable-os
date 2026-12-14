# First deploy

> **Stage 68 (ADR 1310):** the app and the runner run on Node and are no longer Cloudflare
> Workers; stage 70 ([70-deploy-to-aws.md](stages/70-deploy-to-aws.md)) deploys them on AWS. Their
> `wrangler.jsonc` is now `wrangler.test.jsonc`, a test-only config; a release carries no app or
> runner Worker, and `pnpm run deploy` refuses. What this page says of deploying `crm-app` and
> `crm-runner` to Cloudflare describes the hosts installed before stage 68.

The shortest path for one owner on their own Cloudflare account: `cos install` with a Postgres
database. [`deploying.md`](deploying.md) is the full reference.

**Status:** `cos install` on Postgres has been run against the fake Cloudflare API and a local
Postgres; the spec's check on a real account and a real Neon database
([stage 67](stages/67-postgres.md), criterion 13) is still to be run.
[What only a real account can prove](#what-only-a-real-account-can-prove) lists what to watch.

## 1. Before you start

On your machine: Node 24 or later and pnpm 10. Until the CLI is published as stable, run it from a
checkout of this repository:

```sh
pnpm install && pnpm --filter create-composable-os build
alias cos="node $PWD/packages/create-composable-os/dist/cli.js"
```

**A Postgres database.** Neon is what the project uses: create a project in the region nearest
your staff and customers (Sydney for Australia), and copy the connection string of its **direct**
endpoint (not the pooled one: Hyperdrive pools connections itself). Any other Postgres the Workers
can reach over TLS works too. Keep the string as you keep a password.

In the [Cloudflare dashboard](https://dash.cloudflare.com):

1. **Workers Paid.** Subscribe under Workers & Pages → Plans. Durable Objects, Workflows, Worker
   Loader and Hyperdrive's use here need it.
2. **A workers.dev subdomain.** Open Workers & Pages once and pick one. Without it the install
   stops at the first Worker. Your app will be at `https://crm-app.<subdomain>.workers.dev`.
3. **An API token.** My Profile → API Tokens → Create Token → Custom token, limited to your account,
   with the account permissions in [deploying.md](deploying.md#installing-npx-composable-oscli-install):
   Workers Scripts, Hyperdrive, Workers R2 Storage, Workers KV Storage, Queues and Vectorize, each
   Edit, and Account Settings Read; with in-app AI (the default) also AI Gateway Edit and Account
   API Tokens Edit.
4. **Your account id.** It is on the right of the Workers & Pages overview.

### Optional: your own hostname

`--hostname crm.example.com`, on a zone in this account. The token then also needs Zone: Read and
Workers Routes: Edit on that zone.

## 2. Install

```sh
export CLOUDFLARE_API_TOKEN=<the token from step 1>
read -rs COS_DATABASE_URL && export COS_DATABASE_URL     # paste the connection string; not echoed
cos install --account <your account id>
```

Without `COS_DATABASE_URL` it asks for the string, hidden. It is never a flag (a flag is kept in
shell history and the process list). The install sends it to Hyperdrive, which keeps the password;
`cos` never prints, logs or stores it.

The install downloads the newest release, checks its sha256 and its build attestation, then makes
the Hyperdrive configuration (`crm`), builds the schema `host` in your database from the release's
baseline, creates the bucket, the KV namespace, the queues, the Vectorize index and the AI Gateway,
uploads both Workers and prints the URL. If it stops part way, fix the cause and run it again: it
changes only what is missing.

**Where the data is stored.** The records are in your database, in the region you chose for it;
the Workers that reach it are placed beside it. `--location oc` asks Cloudflare to create the
buckets in Oceania where it can: a preference, not a guarantee, and only at the first install. See
[Where data is stored](deploying.md#where-data-is-stored).

## 3. Verify

```sh
node scripts/smoke-deployment.mjs https://crm-app.<subdomain>.workers.dev
```

It sends GET requests only. Every line should say `ok`. Then, **straight away**, because the first
account to sign up becomes the admin:

1. Open `<url>/setup` and create the first account.
2. Walk through the setup wizard. Its AI step states what this deployment is set up for.
3. Create a person and an organisation.
4. Ask the assistant something. In Settings → Platform → AI, press Test on a role.
5. Open System status and press Run workflow.

## 4. Update

Take a backup of the database first: on Neon, a branch or a snapshot of the project. Then:

```sh
cos upgrade --backup-taken
```

or Settings → Platform → Updates, which asks you to confirm the backup. Every pending migration is
applied in one transaction: a migration that fails changes nothing.

## 5. Roll back

`cos rollback` (or Settings → Updates → History → Roll back) redeploys the release the update
replaced. It restores no data: after an update that applied migrations, restore the database from
the backup first (on Neon, restore the branch), then `cos rollback --database-restored`.

To start again from nothing: `cos uninstall` deletes the Workers, the bucket, the namespace and the
Hyperdrive configuration, never the database. Drop the schema `host` (or delete the Neon project)
yourself.

## Known limits

- **The first account is first come, first served.** Until you create it, anyone who finds the URL
  can. Sign up as soon as the install finishes, or put Cloudflare Access in front first.
- **Later users** are invited from Settings → People and access → Users and roles.
- **Integrations are separate.** Add gatekeepers with `--gatekeepers` on the install or a later
  re-run. See [integrations.md](integrations.md).
- **workers.dev has no Cache API.** Dashboard widgets run their query on every view until the app
  is on a custom domain.
- **Rate limit ids.** `namespace_id` 4101 to 4103 and 4201 must be unused in your account.
- **Every query crosses to the database.** Pages are as quick as the distance between the Workers
  and the database allows; keep the database in one region near the people who use it.

## What only a real account can prove

Watch these on the first install:

- **Hyperdrive.** That the configuration is made and the Workers reach the database through it:
  the smoke check's health line says `ok`, and a person you create is still there after a reload.
- **Placement.** That the Workers that bind `HYPERDRIVE` run in the database's region (the
  deployment's Workers settings show their placement).
- **Durable Object migrations.** Both Workers start with one create step
  ([ADR 0352](adr/0352-squash-durable-object-migrations.md)). Check that both uploads are accepted.
- **Plan features.** Worker Loader and the `ai` binding on your plan, and the Worker startup check;
  the limit is 1 second.
- **Authenticated AI Gateway.** Settings → AI → Test on a Workers AI role and on `embed`, using
  [the checklist in deploying.md](deploying.md#verify-on-a-real-account-workers-ai-over-rest-adr-0330).
- **Queues and crons.** Create a record, then check it appears in semantic search within a minute
  or two. Check a routine reaches your thread, which proves `crm-routine-delivery`.
