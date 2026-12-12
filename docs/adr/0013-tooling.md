# ADR 0013: Repo tooling

Status: accepted, 2026-11-04 (stage 0 architecture interview).

## Decision
- A pnpm workspaces monorepo with Turborepo.
- TypeScript in strict mode.
- **Biome** for lint and format.
- **Vitest** with `@cloudflare/vitest-pool-workers` for unit and integration tests, so D1, DOs and Workflows run in workerd.
- **Playwright** for end-to-end tests.
- UI is shadcn/ui on TanStack Start, with shared components in `packages/ui`.

## Amendment, 2026-11-04 (stage 0 build)
`@cloudflare/vitest-pool-workers` has been renamed to **`@cloudflare/vitest-plugin`** and the old
package no longer receives updates. We use `@cloudflare/vitest-plugin` (same integration, same
workerd runtime); the decision is unchanged. Biome's shared config lives in
`packages/config/biome-preset.json` because Biome 2 treats a nested `biome.json` as a second root.

## Amended 2026-12-10 (stage 67, ADR 1101): Postgres, not D1

Tests still run in workerd, now against a real Postgres (the local container,
`scripts/postgres.mjs`, or CI's throwaway one) through a Hyperdrive binding's local connection
string, each test file in a schema of its own. No suite runs on D1.

## Amended 2026-12-11 (ADR 1190): a database of its own, copied from a template

Each test file now runs in a database of its own, copied from a template database the run builds
once ([ADR 1190](1190-test-files-copy-a-migrated-template-database.md)), not in a schema built for
it in the shared database. Still workerd, still a real Postgres through a Hyperdrive binding.
