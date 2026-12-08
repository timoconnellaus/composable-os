// Getting a release you can trust: download its assets from GitHub Releases, verify the bundle
// (SHA256SUMS + build attestation, ADR 0162), then open it (every file checked against the
// manifest). Shared by the CLI and the self-updater, so both refuse the same tampered bundles.
import {
  type ExtraVerifier,
  sameRepository,
  VerificationError,
  verifyBundleBytes,
  verifyProvenance,
} from "./attestation.ts";
import { openBundle, parseSums, type ReleaseBundle, releaseAssetNames } from "./bundle.ts";
import {
  downloadAsset,
  type GitHubOptions,
  getRelease,
  type ReleaseInfo,
  type RequestOptions,
} from "./github.ts";
import { sameDigest, sha256Hex } from "./hash.ts";
import { parseManifest, type ReleaseManifest } from "./manifest.ts";

export interface VerifiedRelease {
  info: ReleaseInfo;
  bundle: ReleaseBundle;
  digest: string;
}

export async function fetchVerifiedRelease(
  version: string,
  options: GitHubOptions & {
    extra?: ExtraVerifier;
    downloadFetch?: typeof fetch;
    /**
     * Check every file against SHA256SUMS only, with no build attestation (stage 92 Part C,
     * decision 10): a release of a private repository, downloaded from its API addresses with
     * the token. The caller decides when that is allowed (the CLI: only inside that repository).
     */
    checksumsOnly?: boolean;
  },
): Promise<VerifiedRelease> {
  const { repository, product } = options;
  const info = await getRelease(version, options);
  const assets = options.checksumsOnly ? (info.apiAssets ?? {}) : info.assets;
  if (!assets.bundle || !assets.sums) {
    throw new VerificationError(`release ${info.tag} has no bundle or SHA256SUMS asset`);
  }
  const download = { ...options, fetch: options.downloadFetch ?? options.fetch };
  const authorized = Boolean(options.checksumsOnly);
  const [bytes, sumsBytes] = await Promise.all([
    downloadAsset(assets.bundle, download, authorized),
    downloadAsset(assets.sums, download, authorized),
  ]);
  const { digest } = await verifyBundleBytes({
    bytes,
    product,
    version: info.version,
    sums: new TextDecoder().decode(sumsBytes),
    repository,
    github: options,
    ...(options.checksumsOnly ? { skipProvenance: true } : {}),
    ...(options.extra && !options.checksumsOnly ? { extra: options.extra } : {}),
  });
  const bundle = await openBundle(bytes);
  if (bundle.manifest.version !== info.version) {
    throw new VerificationError(
      `bundle says it is ${bundle.manifest.version}, but the release is ${info.version}`,
    );
  }
  if (bundle.manifest.product !== product) {
    throw new VerificationError(
      `bundle is a release of ${bundle.manifest.product}, not ${product}`,
    );
  }
  if (!sameRepository(bundle.manifest.repository, repository)) {
    throw new VerificationError(
      `bundle was built for ${bundle.manifest.repository}, not ${repository}`,
    );
  }
  return { info, bundle, digest };
}

/**
 * The release manifest alone (for preflight), without downloading the bundle. It must be the
 * product's own (review of #553): a release carries one manifest per product.
 */
export async function fetchReleaseManifest(
  info: ReleaseInfo,
  options: RequestOptions & { product: string },
) {
  if (!info.assets.manifest) throw new Error(`release ${info.tag} has no manifest asset`);
  const manifest = parseManifest(
    new TextDecoder().decode(await downloadAsset(info.assets.manifest, options)),
  );
  if (manifest.product !== options.product) {
    throw new VerificationError(
      `the manifest of ${info.tag} is ${manifest.product}'s, not ${options.product}'s`,
    );
  }
  return manifest;
}

/**
 * A release's manifest alone, verified as a bundle is (stage 92 Part C): its SHA-256 against
 * SHA256SUMS, then its build attestation (the release workflow attests the manifest beside the
 * bundle), and `extra` when given. What `cos product test` and `cos release build` read the
 * platform's commit from, without downloading the bundle.
 */
export async function fetchVerifiedManifest(
  version: string,
  options: GitHubOptions & { extra?: ExtraVerifier; downloadFetch?: typeof fetch },
): Promise<{ info: ReleaseInfo; manifest: ReleaseManifest; digest: string }> {
  const { repository, product } = options;
  const info = await getRelease(version, options);
  if (!info.assets.manifest || !info.assets.sums) {
    throw new VerificationError(`release ${info.tag} has no manifest or SHA256SUMS asset`);
  }
  const download = { ...options, fetch: options.downloadFetch ?? options.fetch };
  const [bytes, sumsBytes] = await Promise.all([
    downloadAsset(info.assets.manifest, download),
    downloadAsset(info.assets.sums, download),
  ]);
  const name = releaseAssetNames(product, info.version).manifest;
  const listed = parseSums(new TextDecoder().decode(sumsBytes)).get(name);
  const digest = await sha256Hex(bytes);
  if (!listed) throw new VerificationError(`SHA256SUMS does not list ${name}`);
  if (!sameDigest(listed, digest)) {
    throw new VerificationError(
      `${name} has sha256 ${digest}, but the release lists ${listed}: it was changed after it was built`,
    );
  }
  await verifyProvenance(digest, { repository, version: info.version }, options);
  if (options.extra) {
    await options.extra({ bytes, digest, repository, product, version: info.version });
  }
  const manifest = parseManifest(new TextDecoder().decode(bytes));
  if (manifest.version !== info.version || manifest.product !== product) {
    throw new VerificationError(
      `${name} is ${manifest.product} ${manifest.version}, not ${product} ${info.version}`,
    );
  }
  if (!sameRepository(manifest.repository, repository)) {
    throw new VerificationError(`${name} was built for ${manifest.repository}, not ${repository}`);
  }
  return { info, manifest, digest };
}
