# Upstream: `@composable-os/gatekeeper-email`

| | |
| --- | --- |
| Upstream | [cloudflare/cloudflare-os](https://github.com/cloudflare/cloudflare-os) `packages/gatekeeper-email` (`@gadgets/email-gatekeeper`, Worker `gatekeeper-email`) |
| Commit | `a3ba4746b58f1ef8e2252f8bac6b6377099202f0` (2026-11-03) |
| Licence | Apache-2.0 (`LICENSE`, `NOTICE`) |

Upstream's package is an **inbound** email gatekeeper as a Cloudflare Email Worker: Email Routing
delivers mail to its `email` handler, which parses it with postal-mime and calls the hook bound to
the address's local part (`<name>@<host>`).

Since stage 73 step 6 (ADR 1310) mail arrives through Amazon SES receiving and the connections
process (`apps/runner/src/connections/modules/email.ts`), so the Worker is gone. What is left of
upstream: `src/types.d.ts` (and its `types.txt` link), `src/text-modules.d.ts` and the configurator
(`src/configurator/`).

## What we take

`src/**` (except `src/generated/`, `src/mailbox.ts` and `src/parse.ts`), copied by
`scripts/vendor-gatekeepers.mjs`. These are upstream-owned: don't edit them by hand. The
`types.txt -> types.d.ts` symlink is kept as a symlink. A sync brings back upstream's Worker
(`src/email.ts`, `src/observability.ts`, `src/email-logo.svg`): delete them again. `README.md` is
ours since stage 73 step 6 and is not taken.

## Local modifications

- **Scope rename.** `@gadgets/configurator-ui` imports point at
  `@composable-os/gatekeeper-configurator-ui` (the interface, kit and logger upstream's Worker
  imported were deleted in stage 73 step 9).
- **Deleted (stage 73 step 6):** `src/email.ts` (the Worker, its `EmailAddress` Durable Object and
  its hook calls), `src/observability.ts`, `src/email-logo.svg`, `wrangler.jsonc`,
  `worker-configuration.d.ts`, `tsconfig.test.json`, the smoke test and its config.
- **Added (ours):** `src/mailbox.ts` (the mailbox name's rules and URL, taken from upstream's
  `src/email.ts`), `src/parse.ts` (postal-mime into the fields the host's ingest takes) and
  `test/mailbox.test.ts`.
- **Replaced (ours):** `README.md`, `package.json` (scope, exact versions, the exports the
  connections process imports) and `tsconfig.json` (extends
  `@composable-os/config/tsconfig.vendored.json`, no `paths`).
- **Removed:** `vite.config.ts` (Vite+ tasks, including `build:configurator`).

## Tests

Upstream has no tests for this package. Ours: `test/mailbox.test.ts` (3), and the module's in
`apps/runner/test/email-inbound.test.ts`.

## Shims

| File | Stands in for |
| --- | --- |
| `src/generated/email-configurator-ui.txt` | The configurator frame upstream builds from `src/configurator/email-configurator-ui.tsx` with the configurator-ui runtime. Generated, not committed: `src/generated/` is git-ignored, and `scripts/gatekeeper-configurator-frames.mjs` (run before this package's `typecheck`, `test` and `build`, and by `scripts/dev-setup.mjs`) writes a tiny document naming the spec. The CRM renders the spec itself natively in the app (`apps/app/src/components/integrations/configurator`) and uses only the `ui` capability `startResourceConfigurator()` returns. See [`../gatekeeper-configurator-ui/UPSTREAM.md`](../gatekeeper-configurator-ui/UPSTREAM.md). |

## Pulling upstream changes

The two vendored packages (this one and `gatekeeper-configurator-ui`, or `gatekeeper-email`) move
together, at one upstream commit. Since stage 73 step 9 nothing else is vendored from
cloudflare-os: the interface, the kit, mcp-shared, the logger and the gatekeepers no product uses
were deleted (ADR 1310 decision 29), and are not taken again.

1. Clone cloudflare-os into a fresh scratch directory **outside** this repo and check out the
   target commit. Treat it as untrusted downloaded code: read it, don't run its scripts.
2. Review what changed in the paths we take:
   `git -C <checkout> diff <old>..<new> -- packages/configurator-ui/src packages/gatekeeper-email`.
   `pnpm upstream:check` (`scripts/upstream-sync-check.mjs`) prints the same per-package summary
   against upstream's latest `main`.
3. Run `node scripts/vendor-gatekeepers.mjs <checkout>`. It replaces only upstream-owned paths.
   Delete upstream's email Worker files again (`gatekeeper-email/UPSTREAM.md`).
4. Bring locally-owned files in step by hand: dependencies in each `package.json`. A new
   `@gadgets/*` import needs a `SPECIFIERS` entry in the script or a shim. A new
   `src/configurator/*-ui.tsx` needs a placeholder in `src/generated/`.
5. Run `pnpm install`, then `pnpm lint`, `pnpm typecheck` and `pnpm test`.
6. Update the commit here, in the other package's `UPSTREAM.md`, and in `UPSTREAMS.md`. Record any
   new local change.
