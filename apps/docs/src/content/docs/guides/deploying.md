---
title: "Deploying"
description: "Installing a product, a company's own repository and cos deploy, upgrades and rollback."
sidebar:
  order: 6
editUrl: false
---

An outline; the full instructions are in [docs/deploying.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/deploying.md) and the first
deploy of a client repository in [docs/first-deploy.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/first-deploy.md).

## Two ways in

- **A company's own repository**: `cos create <dir>` makes one from the release's template, or
  `cos init` adopts an existing one. Its `product.ts` names the platform version, the packs that
  are on and its apps. `cos deploy` installs the host from that release with its packs, then the
  web app.
- **A product with no repository**: `cos install` installs a product from a verified release
  bundle into a Cloudflare account; `cos upgrade`, `cos rollback`, `cos status` and
  `cos uninstall` manage it.

Every command and option is on the [cos command](/reference/cli/) page.

## What a release is

A release is one reproducible bundle of every Worker, the migrations and every pack, with a
manifest and SHA256SUMS, verified against its build attestation before anything is deployed. The
deploy engine works over the Cloudflare API, with no wrangler
([ADR 0163](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0163-deploy-engine-over-the-cloudflare-api.md),
[ADR 0165](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0165-installer-cli-and-deployment-state.md)). An upgrade asks for the
admin's word that the database provider's backup was taken, runs a preflight, migrates in one
transaction (a failed migration changes nothing), creates any resource the new release adds (as an
install does, with the same code), switches every Worker and smoke-checks, and redeploys the
previous release on failure.

## Where it runs

Every install brings a Postgres database (Neon, or any other the Workers can reach), whose region
is the provider's; the Workers that reach it are placed beside it. A first install may give a
location hint for its buckets ([ADR 0580](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0580-a-location-hint-on-new-installs.md)). Where a client's product is hosted
is decided per client ([ADR 0610](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0610-three-homes-for-a-client-hosted-by-default.md)).

## A host of many clients

One deployment can serve many clients, each with a schema of its own in one Postgres database
([ADR 0611](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0611-one-host-a-database-per-client.md)). The operator runs it with `cos fleet`
and `cos client` ([ADR 0618](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0618-the-operators-commands-for-a-host-of-many-clients.md);
the steps are in [docs/deploying.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/deploying.md), "A host of many clients"):

- A fleet is installed as the hosted product ("Composable OS", `hosts/composable/host.ts`),
  not the CRM: every `cos fleet` and `cos client` command takes `--host composable`, and its
  Workers are `composable-app`, `composable-runner` and so on. A release carries its bundle beside
  the CRM's.
- On AWS (stage 70, being built; [docs/deploying-to-aws.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/deploying-to-aws.md)):
  `cos fleet install --env <e> --domain <d> --callback-hostname <h>` puts the release on the
  fleet's box, making the fleet's keys and secrets once in SSM; `cos fleet upgrade --env <e>` takes
  a newer release across every client: the image, each client's sandbox function, the migrations,
  the restart, a smoke check through CloudFront. A fleet needs no payments setting.
  `cos fleet rollback --env <e>` restarts the release before (refused after a breaking
  migration); `cos fleet status --env <e>` says what runs; `cos fleet check --env <e>` proves the
  sandbox's boundary from inside the deployed functions and runs the conformance suite through
  one, PASS or FAIL per item. The Cloudflare fleet commands are gone.
- `cos client add` gives a client its schema, its own sandbox function and the product its
  required `--product <id>` names (`gym`, `crm`), with any additions (`--add <pack>`): its packs
  are the product's and the additions, derived at every request; `pause`, `resume`, `secret`,
  `export` (to the files bucket) and `remove` follow it through its life. Each reaches the box
  through SSM. A client's own domain is a CloudFront tenant (`cos client hostname add`).
- **Email.** Mail goes through SES in the fleet's region. On a fleet whose deployment names its
  mail domain, `cos client add` gives the client the sender `<id>.<mail domain>`, verified, with no
  record of its own. For its own domain:
  1. The operator runs `cos client sender add <id> <domain>`: an SES identity tagged with the
     fleet, its DKIM and MAIL FROM records printed for the client's DNS. The domain must be exactly
     the From address's domain: `gym.example` does not cover `hello@mail.gym.example`.
  2. Once the records are in, `cos client sender verify <id> <domain>` marks it verified when SES
     has seen them.

  Then the client's host sends its own mail from `no-reply@<domain>`, its built-in mail, with no
  connection for the client's admin to set up; nobody can reply to it. Its sign-in codes go out at
  once (under the Balanced approval policy, where the deployment's approval floor allows); its
  invites and a declined erase request wait for a person's approval each time. A client that wants an address of its own connects Email sending, binds a sender on
  that domain and chooses it as "The host's mail" on Settings → People and access → Users and roles
  ([ADR 0991](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0991-the-hosts-built-in-mail-on-a-host-of-many-clients.md)).

  Until a domain is verified a sign-in code request answers 503 `sign_in_not_set_up`. A client sends only from its
  own verified domains: never from another client's, the fleet's own or an unverified one. A pause,
  an unverify or a removal takes effect within 10 seconds; nothing is sent while a client is
  paused, and nothing after it is removed
  ([ADR 0616](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0616-secrets-and-addresses-per-client.md), "Email sending per client").
- **The first admin.** The owner runs `cos client first-admin-token --staff-hostname <host>` on
  his own machine (refused in CI): it makes a setup token and prints the link and the token's
  SHA-256. The command that names the admin gets only the hash: `cos client add <id> --admin <email>
  --admin-token-sha256 <sha256>` (or later `cos client first-admin <id> --email <email>
  --token-sha256 <sha256>`), which prints neither a token, a link nor the address. The owner sends
  the link himself. Only that address, with that link, by password, within 72 hours, makes the
  first account, which is the admin; with no admin named, nobody can. A single-client install is
  as before (its installer signs up at `/setup`).
- **Videos.** Every client's videos are in the operator's one Stream account, kept apart by the
  host: each stamped with its client, every call and playback token for another client's video
  refused, signed URLs only, nothing that lists them. `cos fleet install` takes the account's ids
  and, from files, its token and signing key, and every upgrade keeps them.
- **A client's settings after `add`.** `cos client setting list|set|unset <id> [NAME] [value]`
  changes `COS_ADDITIONS`, `COS_CLIENT_NAME`, `COS_BUILD_MONTHLY_USD` (the builder's monthly
  allowance in US dollars; none, the host's default), `COS_AI` (`on` or `off`: whether the client
  has AI; none, its fleet's, which is off on live), `COS_SIDE_MENU` (`on` or `off`: whether the staff app
  has the one side menu; none, off), `API_ALLOWED_ORIGINS`,
  `NATIVE_REDIRECT_URIS` and `APPROVAL_EXPIRY_DAYS`, each checked, and `add --setting` takes only these and `COS_PRODUCT`; a
  running host serves the change within 10 seconds. A client's product changes only by `cos
  client product set <id> <product>`, which prints the client's packs, menu and name before and
  after, and refuses when any would change (`--dry-run` first).
  `COS_ADDITIONS` only widens, with packs the release carries and those they require, and parts of
  the client's packs as `<pack>:<part>` (a switchable part its product does not turn on; stage 91);
  the host installs a new pack, or turns a new part on, at the client's next request. The approval floor, the identity provider and open
  sign-up are not changed this way.
- **A client's own name.** `--name <name>` at `add` (`--label` for one more release), or the
  `COS_CLIENT_NAME` setting: the client's screens, sign-in page and mail name it so, never
  another client's.
- **Replies to routine mail** go to the address the client's admin sets on Settings →
  Messages; routine mail keeps going on its own with it. Sign-in codes carry no reply address.
  ([ADR 0618](https://github.com/timoconnellaus/composable-os/blob/main/docs/adr/0618-the-operators-commands-for-a-host-of-many-clients.md), "The first
  client's day one".)


This guide is [docs/guides/deploying.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/guides/deploying.md), written by hand beside the code.
