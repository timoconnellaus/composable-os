# create-composable-os

Install a Composable OS product (github.com/timoconnellaus/composable-os) into your own Cloudflare
account, with a Postgres database for its records (ADR 1101), then upgrade and roll it back. `--host` chooses it; the default, `crm`, is the CRM.
It downloads a release from GitHub Releases, verifies its sha256 and its GitHub build attestation, and talks to the Cloudflare API with your token. No wrangler, no service
of ours, no telemetry.

Not published to npm yet: build it from a checkout (`pnpm --filter create-composable-os build`) and run
`node packages/create-composable-os/dist/cli.js install` wherever this says `npx @composable-os/cli install`.

```sh
COS_DATABASE_URL=... npx @composable-os/cli install   # install (or repair an install); asked, hidden, if unset
npx @composable-os/cli upgrade --backup-taken   # update to the newest release on your channel
npx @composable-os/cli rollback         # undo the last update (redeploy; after migrations, --database-restored)
npx @composable-os/cli status
npx @composable-os/cli install --help           # every option, and the API token permissions
```

The token needs, on the account: Workers Scripts Edit, Hyperdrive Edit, Workers R2 Storage Edit, Workers KV
Storage Edit, Queues Edit, Vectorize Edit and Account Settings Read; with in-app AI (the default)
also AI Gateway Edit and Account API Tokens Edit (the install creates an AI Gateway and its token),
plus Secrets Store Edit for `--provider-key`; for a custom hostname also Zone Read and Workers
Routes Edit on its zone. The CLI never prints secret values.

Full guide: [docs/deploying.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/deploying.md).
