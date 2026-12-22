// The MCP OAuth provider's store as a table in the client's schema (stage 68 step 4): the methods
// of a key-value namespace that `@cloudflare/workers-oauth-provider` calls, over `core_oauth_kv`,
// with their meaning (expiry, metadata, ordered pages by prefix). In Node, on Postgres.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { oauthStore, sweepOAuthStore } from "../src/mcp-oauth-store.ts";
import { db, rawSql, secondDatabase } from "./database.ts";

const T0 = Date.parse("2026-12-14T00:00:00.000Z");
let now = T0;
const store = oauthStore(db, () => now);

beforeEach(async () => {
  now = T0;
  await rawSql.run("DELETE FROM core_oauth_kv");
});

describe("the MCP OAuth store", () => {
  it("reads back what was put, as text or JSON, and null for a key never put", async () => {
    await store.put("client:a", JSON.stringify({ clientId: "a", redirectUris: ["x"] }));
    expect(await store.get("client:a")).toBe('{"clientId":"a","redirectUris":["x"]}');
    expect(await store.get("client:a", { type: "json" })).toEqual({
      clientId: "a",
      redirectUris: ["x"],
    });
    expect(await store.get("client:a", "json")).toEqual({ clientId: "a", redirectUris: ["x"] });
    expect(await store.get("client:none")).toBeNull();
  });

  it("a second put replaces the value, its expiry and its metadata", async () => {
    await store.put("grant:u:g", "1", { expirationTtl: 60, metadata: { v: 1 } });
    await store.put("grant:u:g", "2");
    now = T0 + 120_000;
    expect(await store.get("grant:u:g")).toBe("2");
    expect((await store.list({ prefix: "grant:" })).keys).toEqual([{ name: "grant:u:g" }]);
  });

  it("deletes", async () => {
    await store.put("token:u:g:t", "x");
    await store.delete("token:u:g:t");
    await store.delete("token:never");
    expect(await store.get("token:u:g:t")).toBeNull();
  });

  it("a key past its expirationTtl or expiration reads as absent and is not listed", async () => {
    await store.put("token:a", "a", { expirationTtl: 60 });
    await store.put("token:b", "b", { expiration: Math.floor(T0 / 1000) + 120 });
    await store.put("token:c", "c");
    now = T0 + 59_000;
    expect(await store.get("token:a")).toBe("a");
    now = T0 + 60_000;
    expect(await store.get("token:a")).toBeNull();
    expect(await store.get("token:b")).toBe("b");
    expect((await store.list({ prefix: "token:" })).keys.map((k) => k.name)).toEqual([
      "token:b",
      "token:c",
    ]);
    now = T0 + 120_000;
    expect(await store.get("token:b")).toBeNull();
    expect((await store.list({ prefix: "token:" })).keys.map((k) => k.name)).toEqual(["token:c"]);
  });

  it("lists a key's expiration (seconds) and its metadata", async () => {
    await store.put("grant:u:g", "{}", {
      expiration: Math.floor(T0 / 1000) + 600,
      metadata: { clientId: "c1", v: 1 },
    });
    expect(await store.list({ prefix: "grant:" })).toEqual({
      keys: [
        {
          name: "grant:u:g",
          expiration: Math.floor(T0 / 1000) + 600,
          metadata: { clientId: "c1", v: 1 },
        },
      ],
      list_complete: true,
    });
  });

  it("lists by prefix, in byte order, a page at a time with a cursor", async () => {
    const names = ["grant:u:3", "grant:u:1", "grant:u:2", "grant:v:1", "grant:U:1", "token:u:1"];
    for (const name of names) await store.put(name, "x");
    const first = await store.list({ prefix: "grant:u:", limit: 2 });
    expect(first.keys.map((k) => k.name)).toEqual(["grant:u:1", "grant:u:2"]);
    expect(first.list_complete).toBe(false);
    const cursor = first.list_complete ? undefined : first.cursor;
    const second = await store.list({ prefix: "grant:u:", limit: 2, cursor });
    expect(second).toEqual({ keys: [{ name: "grant:u:3" }], list_complete: true });
    expect((await store.list({ prefix: "grant:" })).keys.map((k) => k.name)).toEqual([
      "grant:U:1",
      "grant:u:1",
      "grant:u:2",
      "grant:u:3",
      "grant:v:1",
    ]);
    expect((await store.list()).keys).toHaveLength(6);
  });

  it("takes a prefix's % and _ literally", async () => {
    await store.put("grant:a_b", "x");
    await store.put("grant:aXb", "x");
    await store.put("grant:a%", "x");
    expect((await store.list({ prefix: "grant:a_" })).keys.map((k) => k.name)).toEqual([
      "grant:a_b",
    ]);
    expect((await store.list({ prefix: "grant:a%" })).keys.map((k) => k.name)).toEqual([
      "grant:a%",
    ]);
  });

  it("gives at most 1,000 keys a page", async () => {
    await rawSql.run(
      "INSERT INTO core_oauth_kv (key, value) SELECT 'token:' || lpad(i::text, 5, '0'), 'x' FROM generate_series(1, 1001) AS i",
    );
    const page = await store.list({ prefix: "token:", limit: 5000 });
    expect(page.keys).toHaveLength(1000);
    expect(page.list_complete).toBe(false);
  });

  it("the daily sweep deletes the expired keys and keeps the rest", async () => {
    await store.put("token:old", "x", { expirationTtl: 60 });
    await store.put("token:live", "x", { expirationTtl: 3600 });
    await store.put("client:forever", "x");
    expect(await sweepOAuthStore(db, T0 + 60_000)).toBe(1);
    const left = await rawSql.all<{ key: string }>("SELECT key FROM core_oauth_kv ORDER BY key");
    expect(left.map((r) => r.key)).toEqual(["client:forever", "token:live"]);
  });

  describe("in the client's schema", () => {
    const other = secondDatabase("other-client");
    beforeAll(async () => {
      await other.ready();
    });

    it("one client's keys are not another's", async () => {
      const theirs = oauthStore(other.db, () => now);
      await store.put("client:a", "ours");
      await theirs.put("client:a", "theirs");
      expect(await store.get("client:a")).toBe("ours");
      expect(await theirs.get("client:a")).toBe("theirs");
      await theirs.delete("client:a");
      expect(await store.get("client:a")).toBe("ours");
    });
  });
});
