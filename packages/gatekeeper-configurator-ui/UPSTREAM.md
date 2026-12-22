# Upstream: `@composable-os/gatekeeper-configurator-ui`

| | |
| --- | --- |
| Upstream | [cloudflare/cloudflare-os](https://github.com/cloudflare/cloudflare-os) `packages/configurator-ui` (`@gadgets/configurator-ui`) |
| Commit | `a3ba4746b58f1ef8e2252f8bac6b6377099202f0` (2026-11-03) |
| Licence | Apache-2.0 (`LICENSE`, `NOTICE`) |

The authoring API that gatekeeper resource-configurator modules (`src/configurator/*-ui.tsx` in
`gatekeeper-email`, and our own such as `gatekeeper-google`'s calendar picker) import: types plus component stubs (`h`, `Section`,
`Field`, `HierarchyPicker`, …) that throw if called outside the sandbox runtime.

## What we take

`src/index.ts`, `src/runtime/options.ts` and `src/runtime/options.test.ts`, byte-identical.

## Local modifications

- **Not vendored: the sandbox runtime and the frame build.** Upstream renders each configurator
  module in a sandboxed iframe with Kumo components on Preact and Tailwind, bundled by
  `build/` and `scripts/build-gatekeeper-configurator.ts` into `src/generated/*.txt` in each
  gatekeeper. The CRM renders the configurator modules natively instead (stage 6): the app aliases
  this package to its own React runtime built from `@composable-os/ui`'s shadcn components
  (`apps/app/src/components/integrations/configurator/runtime.tsx`, wired up by `vite-plugin.ts`
  there) and drives each gatekeeper's `ui` capability through the server. The modules themselves
  stay unchanged; they are still type-checked and unit-tested in their own packages.
- **Ours:** `package.json`, `tsconfig.json`, `vitest.config.ts` (Node, as upstream).

## Generated frames in place of this package's build

The gatekeepers still import their frames (`src/generated/<name>-configurator-ui.txt`, which
`startResourceConfigurator()` returns as `iframeHtml`). Those files are generated, not committed:
`src/generated/` is git-ignored in every gatekeeper, and `scripts/gatekeeper-configurator-frames.mjs`
writes a tiny document naming the spec for every frame the gatekeepers' sources import. Each gatekeeper's `typecheck`, `test` and
`build` run it first, as does `scripts/dev-setup.mjs`. This package's `test` runs it with `--check`,
which fails if git tracks a frame or would not ignore one. The CRM never shows these documents.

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
