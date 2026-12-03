# Release tooling

How releases are built (ADR 0053, ADR 0160, ADR 0161). Deploying them is `packages/release` and
`packages/create-composable-os`.

- `build-release.ts --version X.Y.Z [--out release-out]` runs `pnpm build`, bundles every Worker
  exactly as `wrangler deploy` would (`--dry-run --outdir`, the pinned wrangler; cos-runner's main
  module then minified for whitespace only by `apps/runner/scripts/build.mjs`, ADR 0043 as
  amended 2026-11-23), collects cos-app's
  assets and the core migrations, generates the manifest and writes `composable-os-<product>-<v>.tar.gz`,
  `composable-os-<product>-<v>.manifest.json` and `SHA256SUMS`. Two builds of one commit are byte-identical; the release
  workflow builds twice and compares.
- `--hosts all` (what the release workflow runs) builds every product in `hosts/index.ts`,
  the CRM and the hosted product a host of many clients is installed as, each into a folder of its
  own exactly as it would be built alone, then merges them (`merge.ts`): each product's bundle and
  manifest under its own name and one `SHA256SUMS` listing every file, refused if a part's files
  are not what its own `SHA256SUMS` lists.
- `--images-pushed` (release.yml passes it when its push job pushed this version's checks image,
  `push-checks-image.ts`): the manifest names the container images. Without it, cos-checks'
  entry names none and a fleet runs without the checks sandbox (ADR 1092).
- `manifest-lib.ts` turns each `wrangler.jsonc` into the manifest (bindings, resources, secrets,
  crons, Durable Object migrations, queue consumers), with placeholders for account values. An
  unknown wrangler key fails the build: decide how installed deployments get it, then extend the
  generator. Remote-only bindings the committed configs leave out (stage 7a's `ai` and
  `vectorize`) come from a package's `deploy-inputs.json` `features`, tagged with the feature so an
  install with `--ai off` skips them.
- **Golden file:** `test/testdata/golden-manifest.json`. Any change to a Worker's config, a
  `deploy-inputs.json` or the migrations changes it. Review the diff, then regenerate:
  `UPDATE_GOLDEN=1 pnpm --filter @composable-os/release-scripts test`.
- **Completeness:** `test/release-completeness.test.ts` fails when a pack under `packs/` or a block
  under `blocks/` or `packs/*/blocks/` is not in what a release publishes (the bundle, its client
  kit, the npm packages). Something left out on purpose goes in its allow-list, with why.
- `changelog.ts --tag vX.Y.Z` writes the release notes from PR titles (`--all` for a whole changelog).
- `inspect-bundle.ts <bundle>` opens a bundle the way deployers do and prints what it holds.

Releasing: push a tag `vX.Y.Z` or `vX.Y.Z-beta.N` on main. `.github/workflows/release.yml` builds,
checks reproducibility, attests, drafts the GitHub Release, runs the install test and publishes.
