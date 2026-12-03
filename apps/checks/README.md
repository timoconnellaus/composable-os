# The checks sandbox (`@composable-os/checks`)

Stage 87 step 4, [ADR 1092](../../docs/adr/1092-the-checks-sandbox.md). The builder's checks that
need Node, run on a business's own extension in a container with no network: `cos ext test`
(every tool and automation named in a test, then the tests in workerd) and the screen lint (the
shared parts, the block lint, the display lint, from the checkout's `scripts/`).

- `src/run.ts`, `src/screens.ts`: the checks, on `{ id, files, declares }` for each extension
  (`declares`: its tools' and automations' names, from the manifest the runner evaluated).
- `src/server.ts`: `POST /run { extensions }` → `{ tests, screens, ms }`. Each run is a job
  process (`src/job.ts`) in a process group of its own, killed with everything it started at its
  five-minute deadline or when the caller goes (`src/supervise.ts`). Bundled to `bundle/server.mjs`
  and `bundle/job.mjs` (`scripts/build.mjs`).
- An extension's code never runs in Node here: its tests run in workerd, and its files are read
  as text. The tests see only its source files (no config file, no dot-file); the lint reads every
  file.
- `Dockerfile`: the image, built from the checkout's tracked files (`scripts/build-image.mjs`), so
  the checks are the release's own and no untracked file is in it. The checks' user writes only
  `work/`.
- `src/worker.ts`, `wrangler.jsonc`: cos-checks, the Worker holding the container
  (`enableInternet = false`, one per client by the `cos-checks-instance` header). cos-runner reaches
  it over `CHECKS_SANDBOX`.

```sh
pnpm --filter @composable-os/checks dev          # the server on http://localhost:8788 (no container)
pnpm --filter @composable-os/checks test         # the checks on real extensions (slow: workerd each)
pnpm --filter @composable-os/checks image:test   # build the image and prove it, with no network
```

Under `pnpm dev`, the runner sends checks to `COS_CHECKS_URL` (`apps/runner/.dev.vars`,
`http://localhost:8788`); with the server not running, Build says the tests did not run. The server
on a developer's machine has the machine's network; only the container has none.

`pnpm build` writes the server's bundles to `bundle/` (what the image runs) and the Worker to
`dist/` (`wrangler deploy --dry-run`, without the image). cos-checks is a fleet Worker: the release
pushes the image to the fleet account's registry (`scripts/release/push-checks-image.ts`) and the
deploy engine makes its container application. Without the image or a token that may use
Containers, a fleet runs without the sandbox and says so (ADR 1092, "The release, and a fleet";
docs/deploying.md, "The checks sandbox on a fleet").
