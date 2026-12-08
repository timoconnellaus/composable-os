// Attestation verification (AC2): a genuine release verifies; a tampered bundle is refused
// whether or not the attacker also rewrote SHA256SUMS; attestations from another workflow, ref
// or repository do not count.
import { describe, expect, it } from "vitest";
import {
  fetchVerifiedManifest,
  fetchVerifiedRelease,
  listReleases,
  VerificationError,
} from "../src/index.ts";
import { buildFixtureRelease, FakeGitHub, FIXTURE_PRODUCT } from "../src/testing/index.ts";

function options(github: FakeGitHub) {
  return {
    apiBase: github.api,
    fetch: github.fetch,
    repository: github.repository,
    product: FIXTURE_PRODUCT,
  };
}

describe("release verification", () => {
  it("accepts a release with a matching digest and attestation", async () => {
    const github = new FakeGitHub();
    const release = await buildFixtureRelease({ version: "1.0.0" });
    await github.publish(release);
    const verified = await fetchVerifiedRelease("1.0.0", options(github));
    expect(verified.digest).toBe(release.digest);
    expect(verified.bundle.manifest.version).toBe("1.0.0");
  });

  it("refuses a swapped bundle (SHA256SUMS mismatch)", async () => {
    const github = new FakeGitHub();
    const release = await buildFixtureRelease({ version: "1.0.0" });
    const other = await buildFixtureRelease({ version: "1.0.0", gatekeeperRevision: 666 });
    await github.publish(release, { tamper: { bytes: other.bundle } });
    await expect(fetchVerifiedRelease("1.0.0", options(github))).rejects.toThrow(
      /changed after it was built/,
    );
  });

  it("refuses a swapped bundle even with rewritten SHA256SUMS (no attestation)", async () => {
    const github = new FakeGitHub();
    const release = await buildFixtureRelease({ version: "1.0.0" });
    const other = await buildFixtureRelease({ version: "1.0.0", gatekeeperRevision: 666 });
    await github.publish(release, { tamper: { bytes: other.bundle, rewriteSums: true } });
    await expect(fetchVerifiedRelease("1.0.0", options(github))).rejects.toThrow(VerificationError);
  });

  it("refuses attestations from another workflow, ref or repository", async () => {
    for (const workflow of [
      { path: ".github/workflows/ci.yml" },
      { ref: "refs/heads/main" },
      { repository: "https://github.com/someone/fork" },
    ]) {
      const github = new FakeGitHub();
      await github.publish(await buildFixtureRelease({ version: "1.0.0" }), { workflow });
      await expect(fetchVerifiedRelease("1.0.0", options(github))).rejects.toThrow(
        /no valid build attestation/,
      );
    }
  });

  it("lists releases per channel, newest first, skipping drafts", async () => {
    const github = new FakeGitHub();
    await github.publish(await buildFixtureRelease({ version: "1.0.0" }));
    await github.publish(await buildFixtureRelease({ version: "1.1.0-beta.1" }));
    await github.publish(await buildFixtureRelease({ version: "1.1.0" }), { draft: true });
    const stable = await listReleases("stable", options(github));
    const beta = await listReleases("beta", options(github));
    expect(stable.map((r) => r.version)).toEqual(["1.0.0"]);
    expect(beta.map((r) => r.version)).toEqual(["1.1.0-beta.1", "1.0.0"]);
  });
});

describe("a release's manifest alone (stage 92 Part C: the platform's commit)", () => {
  it("is verified against SHA256SUMS and the attestation of the manifest", async () => {
    const github = new FakeGitHub();
    const release = await buildFixtureRelease({ version: "1.0.0" });
    await github.publish(release, { attest: false });
    // Attested: the release workflow attests the manifest beside the bundle.
    const { sha256Hex } = await import("../src/index.ts");
    github.attest(await sha256Hex(release.manifestText), "v1.0.0");
    const verified = await fetchVerifiedManifest("1.0.0", options(github));
    expect(verified.manifest.commit).toBe(release.manifest.commit);
  });

  it("refuses a manifest with no attestation of its own", async () => {
    const github = new FakeGitHub();
    // Only the bundle is attested here.
    await github.publish(await buildFixtureRelease({ version: "1.0.0" }));
    await expect(fetchVerifiedManifest("1.0.0", options(github))).rejects.toThrow(
      /no build attestation/,
    );
  });
});

describe("--checksums-only (stage 92 Part C, decision 10)", () => {
  it("takes a private repository's release with no attestation, by its token and SHA256SUMS", async () => {
    const github = new FakeGitHub();
    github.privateToken = "ghs_token";
    const release = await buildFixtureRelease({ version: "1.0.0" });
    await github.publish(release, { attest: false });
    const withToken = { ...options(github), token: "ghs_token" };
    await expect(fetchVerifiedRelease("1.0.0", withToken)).rejects.toThrow();
    const verified = await fetchVerifiedRelease("1.0.0", { ...withToken, checksumsOnly: true });
    expect(verified.digest).toBe(release.digest);
    await expect(
      fetchVerifiedRelease("1.0.0", { ...options(github), checksumsOnly: true }),
    ).rejects.toThrow();
  });

  it("still refuses a changed bundle", async () => {
    const github = new FakeGitHub();
    const release = await buildFixtureRelease({ version: "1.0.0" });
    const other = await buildFixtureRelease({ version: "1.0.0", gatekeeperRevision: 666 });
    await github.publish(release, { attest: false, tamper: { bytes: other.bundle } });
    await expect(
      fetchVerifiedRelease("1.0.0", { ...options(github), checksumsOnly: true }),
    ).rejects.toThrow(/changed after it was built/);
  });
});
