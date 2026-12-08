// Public GitHub Releases: the only place release bundles come from, and the only thing an update
// check reads (no telemetry, ADR 0166). Unauthenticated by default, so the GitHub API's anonymous
// rate limit applies (60 requests an hour per IP); callers cache.
import { releaseAssetNames } from "./bundle.ts";
import {
  bareVersion,
  type Channel,
  channelOf,
  compareVersions,
  isVersion,
  visibleOnChannel,
} from "./semver.ts";

export const GITHUB_API = "https://api.github.com";

/** The user agent of every request the installer and the self-updater make to GitHub. */
export const USER_AGENT = "cos-updater";

export interface GitHubOptions extends RequestOptions {
  /** GitHub `owner/repo` releases are read from: the product's update repository, or a fork's. */
  repository: string;
  /** The product's id: one repository can publish releases of several products. */
  product: string;
}

/** How a request to GitHub is made, whatever it asks for. */
export interface RequestOptions {
  /** API base, for tests (a fake GitHub). */
  apiBase?: string;
  fetch?: typeof fetch;
  /** Optional token, only to raise the rate limit. Never required. */
  token?: string;
}

export interface ReleaseInfo {
  version: string;
  tag: string;
  channel: Channel;
  name: string;
  /** The release notes: the changelog generated from PR titles. */
  notes: string;
  publishedAt: string | null;
  url: string;
  assets: { bundle?: string; manifest?: string; sums?: string };
  /**
   * The same assets' API addresses, which a token can download from a private repository
   * (stage 92 Part C, `--checksums-only`); the browser addresses above cannot.
   */
  apiAssets?: { bundle?: string; manifest?: string; sums?: string };
}

interface GitHubRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  html_url: string;
  assets: { name: string; browser_download_url: string; url: string }[];
}

function headers(options: RequestOptions): HeadersInit {
  return {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": USER_AGENT,
    ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
  };
}

/** Thrown when GitHub refuses a call for its rate limit: says what to do, never the token. */
export class GitHubRateLimitError extends Error {
  override name = "GitHubRateLimitError";
}

/** A GitHub answer that is its rate limit (403 or 429 with none left), as words to act on. */
function rateLimited(response: Response, withToken: boolean): GitHubRateLimitError | null {
  const remaining = response.headers.get("x-ratelimit-remaining");
  if (response.status !== 429 && !(response.status === 403 && remaining === "0")) return null;
  const reset = Number(response.headers.get("x-ratelimit-reset"));
  const at =
    Number.isFinite(reset) && reset > 0
      ? ` It resets at ${new Date(reset * 1000).toISOString()}.`
      : "";
  return new GitHubRateLimitError(
    withToken
      ? `GitHub's API rate limit for this token was reached.${at}`
      : `GitHub's API rate limit for calls without a token was reached (60 an hour).${at} Set GH_TOKEN or GITHUB_TOKEN to a GitHub token (no scopes needed) and run again.`,
  );
}

export async function githubJson<T>(path: string, options: RequestOptions): Promise<T> {
  const response = await (options.fetch ?? fetch)(`${options.apiBase ?? GITHUB_API}${path}`, {
    headers: headers(options),
  });
  if (!response.ok) {
    const limit = rateLimited(response, Boolean(options.token));
    if (limit) throw limit;
    throw new Error(`GitHub ${path}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

function toInfo(release: GitHubRelease, product: string): ReleaseInfo | null {
  const version = bareVersion(release.tag_name);
  if (release.draft || !isVersion(version)) return null;
  const channel = channelOf(version);
  // A tag and its prerelease flag must agree; a mismatch is not a release we offer.
  if (release.prerelease !== (channel === "beta")) return null;
  const names = releaseAssetNames(product, version);
  const find = (name: string) => release.assets.find((a) => a.name === name)?.browser_download_url;
  const api = (name: string) => release.assets.find((a) => a.name === name)?.url;
  return {
    version,
    tag: release.tag_name,
    channel,
    name: release.name ?? release.tag_name,
    notes: release.body ?? "",
    publishedAt: release.published_at,
    url: release.html_url,
    assets: {
      bundle: find(names.bundle),
      manifest: find(names.manifest),
      sums: find(names.sums),
    },
    apiAssets: {
      bundle: api(names.bundle),
      manifest: api(names.manifest),
      sums: api(names.sums),
    },
  };
}

/** Published releases visible on `channel`, newest first. Drafts and odd tags are skipped. */
export async function listReleases(
  channel: Channel,
  options: GitHubOptions,
): Promise<ReleaseInfo[]> {
  const repo = options.repository;
  const releases = await githubJson<GitHubRelease[]>(
    `/repos/${repo}/releases?per_page=50`,
    options,
  );
  return releases
    .map((release) => toInfo(release, options.product))
    .filter((r): r is ReleaseInfo => r !== null && visibleOnChannel(r.version, channel))
    .sort((a, b) => compareVersions(b.version, a.version));
}

/** One release by version. */
export async function getRelease(version: string, options: GitHubOptions) {
  const repo = options.repository;
  const release = await githubJson<GitHubRelease>(
    `/repos/${repo}/releases/tags/v${bareVersion(version)}`,
    options,
  );
  const info = toInfo(release, options.product);
  if (!info) throw new Error(`v${version} is not a published release`);
  return info;
}

/** Downloads a release asset (follows GitHub's redirect to its storage). */
export async function downloadAsset(
  url: string,
  options: RequestOptions = {},
  /** Send the token (an asset's API address in a private repository); never to a browser one. */
  authorized = false,
): Promise<Uint8Array> {
  const response = await (options.fetch ?? fetch)(url, {
    headers: {
      "user-agent": USER_AGENT,
      accept: "application/octet-stream",
      ...(authorized && options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    redirect: "follow",
  });
  if (!response.ok) {
    const limit = rateLimited(response, Boolean(options.token));
    if (limit) throw limit;
    throw new Error(`download ${url}: HTTP ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
