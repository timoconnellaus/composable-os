// A Vectorize index made again under the name of one deleted minutes before (a reinstall after an
// uninstall, as the install test does on every run): Cloudflare answers for a while that the
// index is deleted (HTTP 410, 40027), and the install asks again rather than failing.
import { describe, expect, it } from "vitest";
import {
  CloudflareClient,
  neededResources,
  openBundle,
  provisionResources,
  whileIndexDeleted,
} from "../src/index.ts";
import { buildFixtureRelease, FakeCloudflare } from "../src/testing/index.ts";
import { nodeSqliteEngine } from "../src/testing/node-sqlite.ts";

const ACCOUNT = "acc0000000000000000000000000test";

function world() {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  return { cf, api };
}

const deleted = () =>
  Response.json(
    { success: false, errors: [{ code: 40027, message: "index deleted" }], result: null },
    { status: 410 },
  );

describe("a Vectorize index just made again", () => {
  it("is asked again while it answers as deleted, then gets its metadata index", async () => {
    const { cf, api } = world();
    let refusals = 2;
    cf.failOn = (_method, path) => {
      if (!path.includes("/metadata_index/") || refusals === 0) return undefined;
      refusals--;
      return deleted();
    };
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    await provisionResources(
      api,
      ACCOUNT,
      neededResources(bundle.manifest, []),
      () => {},
      {},
      {
        retryDelayMs: 0,
      },
    );
    expect(refusals).toBe(0);
    expect(cf.vectorizeMetadata.get("demo-records")).toEqual([
      { propertyName: "object", indexType: "string" },
    ]);
  });

  it("gives up after its attempts, and never retries another error", async () => {
    const gone = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: async () => deleted(),
    });
    let calls = 0;
    const stillDeleted = () => {
      calls++;
      return gone.listVectorizeMetadataIndexes(ACCOUNT, "demo-records");
    };
    await expect(whileIndexDeleted(stillDeleted, 0, 3)).rejects.toThrow(/HTTP 410/);
    expect(calls).toBe(3);

    const { api } = world();
    let other = 0;
    const missing = () => {
      other++;
      return api.listVectorizeMetadataIndexes(ACCOUNT, "missing");
    };
    await expect(whileIndexDeleted(missing, 0)).rejects.toThrow(/HTTP 404/);
    expect(other).toBe(1);
  });
});
