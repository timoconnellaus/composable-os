# Release tooling

How releases are built (ADR 0053, ADR 0160, ADR 0161). Deploying them is `packages/release` and
`packages/create-composable-os`.

- `build-release.ts --version X.Y.Z [--out release-out]` runs `pnpm build`, bundles every Worker
  exactly as `wrangler deploy` would (`--dry-run --outdir`, the pinned wrangler), collects the
  Postgres files, generates the manifest and writes `composable-os-<product>-<v>.tar.gz`,
  `composable-os-<product>-<v>.manifest.json` and `SHA256SUMS`. Two builds of one commit are byte-identical; the release
  workflow builds twice and compares.
- `--hosts all` (what the release workflow runs) builds every product in `hosts/index.ts`,
  the CRM and the hosted product a host of many clients is installed as, each into a folder of its
  own exactly as it would be built alone, then merges them (`merge.ts`): each product's bundle and
  manifest under its own name and one `SHA256SUMS` listing every file, refused if a part's files
  are not what its own `SHA256SUMS` lists.
- `--commit <sha>` and `--platform-version <v>` (stage 92 Part C; what `cos release build` passes in
  a product repository): the manifest's `commit` is the product repository's, and its `platform`
  names the pinned platform version and this checkout's commit. Without them a release names
  itself: `platform: { version, commit }` is its own version and commit. The kit's `catalog.json`
  is read with the platform's own host and catalogue, whatever the build is for.
- `--checks-file <checks.json>` (release.yml passes it from its `checks-image` job, stage 69 step
  8): the checks image's record (`apps/checks/scripts/build-image.mjs --push --record`), the
  manifest's `checks`, which a fleet's deploy copies into its ECR repository for its checks
  function. Without it the release names no checks image and the deploy leaves the function as it is.
- **No app or runner Worker** since stage 68 (ADR 1310): cos-app and cos-runner run on Node and
  stage 70 builds and deploys them on AWS. Their `wrangler.test.jsonc` is a test-only config for the
  parts stages 69 to 97 replace, never read here; `manifest-lib.ts` lists `apps/app` and
  `apps/runner` as not released. A release's Workers are the gatekeepers and the fleet Workers.
- `manifest-lib.ts` turns each `wrangler.jsonc` into the manifest (bindings, resources, secrets,
  crons, Durable Object migrations, queue consumers), with placeholders for account values. An
  unknown wrangler key fails the build: decide how installed deployments get it, then extend the
  generator. Remote-only bindings the committed configs leave out (stage 7a's `ai` and
  `vectorize`, the app's and the runner's until stage 68) come from a package's `deploy-inputs.json` `features`, tagged with the feature so an
  install with `--ai off` skips them.
- **Golden file:** `test/testdata/golden-manifest.json`. Any change to a Worker's config, a
  `deploy-inputs.json` or the migrations changes it. Review the diff, then regenerate:
  `UPDATE_GOLDEN=1 pnpm --filter @composable-os/release-scripts test`.
- **Completeness:** `test/release-completeness.test.ts` fails when a pack under `packs/` or a block
  under `blocks/` or `packs/*/blocks/` is not in what a release publishes (the bundle, its client
  kit, the npm packages). Something left out on purpose goes in its allow-list, with why.
- `npm-packages.ts` builds every npm package, `@composable-os/products` (the product framework,
  without its `./built` and `./catalogue`, which only a host build has) and
  `@composable-os/demo-data` among them (stage 92). `check-npm-packages.ts` makes a fresh client
  repository from them, then a fresh product repository (the fixture product in a repository of its
  own) and runs `cos product check` against the built release and `cos product test` on this
  checkout (`--platform-source`).
- `changelog.ts --tag vX.Y.Z` writes the release notes from PR titles (`--all` for a whole changelog).
- `inspect-bundle.ts <bundle>` opens a bundle the way deployers do and prints what it holds.

Releasing: push a tag `vX.Y.Z` or `vX.Y.Z-beta.N` on main. `.github/workflows/release.yml` builds,
checks reproducibility, attests, drafts the GitHub Release, runs the install test and publishes.
