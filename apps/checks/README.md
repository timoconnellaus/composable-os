# The builder's checks (`@composable-os/checks`)

Stage 87 step 4 ([ADR 1092](../../docs/adr/1092-the-checks-sandbox.md)); stage 69 step 8
([ADR 1310](../../docs/adr/1310-one-target-aws.md) decision 26). The checks a business's own
extension gets before the builder may publish it: `cos ext test` (every tool and automation named
in a test, then its tests in Node vitest) and the screen lint (the shared parts, the block lint,
the display lint, from the checkout's `scripts/`). Deployed, they run in the fleet's checks
function: a Lambda function built from this image, in the sandbox subnets with no route out, one
invocation per check run.

- `src/run.ts`, `src/screens.ts`: the checks, on `{ id, files, declares }` for each extension
  (`declares`: its tools' and automations' names, from the manifest the sandbox evaluated). Each
  run writes a folder of its own under the temporary folder (`/tmp/cos-checks`, the one place a
  Lambda function may write), with a `node_modules` of links to what a test may import (vitest,
  the SDK, the test config), so vite writes into the run, never into the read-only toolchain. The
  tests run under `defineExtensionTestConfig` (`@composable-os/config/extension-test`), see only
  the extension's source files (no config file, no dot-file), and get none of the function's
  environment (no credentials); the lint reads every file.
- `src/supervise.ts`, `src/job.ts`: each run is a job process in a process group of its own,
  killed with everything it started at its five-minute deadline or when the caller goes.
- `src/function.ts`, `src/lambda.ts`: the function. `lambda.ts` is the image's command, the
  runtime interface client (Lambda's Runtime API, three requests): it takes one invocation, empties
  `/tmp`, runs it, answers, empties `/tmp` again and exits, so no environment serves a second run.
  `function.ts` handles the invocation, which carries only the host's door, a token for this run
  and the deadline: it reads the run's extensions from the door (`GET /checks`), runs the checks,
  and posts the answer there (`POST /checks`). The host's side is `checksFunction` in
  `@composable-os/sandbox`.
- `src/server.ts`: the same checks as a server for development (`POST /run { extensions }` →
  `{ tests, screens, ms }`), which the runner reaches at `COS_CHECKS_URL`.
- `Dockerfile`: the image, built from the checkout's tracked files (`scripts/build-image.mjs`), so
  the checks are the release's own and no untracked file is in it. Nothing in it is writable by a
  run.

```sh
pnpm --filter @composable-os/checks dev          # the server on http://localhost:8788
pnpm --filter @composable-os/checks test         # the checks, the function and its command, on real extensions
pnpm --filter @composable-os/checks image:test   # build the image and prove it as Lambda runs it
```

Under `pnpm dev`, the runner sends checks to `COS_CHECKS_URL` (`apps/runner/.dev.vars`,
`http://localhost:8788`); with the server not running, Build says the tests did not run. The server
on a developer's machine has the machine's network; only the function has none (`fetch` is refused
in every extension's tests, there too).

The release builds the image for linux/arm64, proves it with `image:test` (no network, the image
read-only but `/tmp`, a user that owns nothing in it), pushes it to GHCR and names it in the
manifest (`checks`, `--checks-file`); the AWS engine copies it into the fleet's ECR repository and
points the checks function at it ([deploying-to-aws.md](../../docs/deploying-to-aws.md), "What the
checks function must be").
