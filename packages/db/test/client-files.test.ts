// A client's files kept apart (stage 66 step 4, ADR 0615), on the fleet's bucket on S3 (stage 68
// step 9; scripts/s3.mjs locally): code holding client A's BLOBS tries every way it has to reach
// client B's part, and fails. In Node, on the real store. The other bindings' wrappers are
// client-bindings.test.ts's, on the Workers pool until their stages replace them.
import { describe, expect, it } from "vitest";
import { ClientPartError, clientKey, keepBucketApart } from "../src/client-bindings.ts";
import type { ClientId } from "../src/registry.ts";
import { testS3Bucket } from "../testing/s3.ts";

const real = testS3Bucket();
/** Two clients of this run's own, so runs never meet in the bucket. */
const run = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
const A = `gym-a-${run}` as ClientId;
const B = `gym-b-${run}` as ClientId;
const a = keepBucketApart(real, A);
const b = keepBucketApart(real, B);

/** Every property, own or inherited, of a wrapped binding: none is the real binding. */
function expectNoWayBack(wrapped: unknown, realBinding: unknown) {
  const seen = new Set<unknown>();
  const walk = (value: unknown, path: string, depth: number) => {
    if (value === null || (typeof value !== "object" && typeof value !== "function")) return;
    expect(value === realBinding, path).toBe(false);
    if (seen.has(value) || depth > 4) return;
    seen.add(value);
    for (const key of Reflect.ownKeys(value as object)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor && "value" in descriptor)
        walk(descriptor.value, `${path}.${String(key)}`, depth + 1);
    }
  };
  walk(wrapped, "binding", 0);
}

/** The methods a test below has tried against B's part (the last test checks every one is). */
const tried = new Set<string>();

describe("files (BLOBS): a key prefix per client", () => {
  it("keeps what each writes under its own prefix, and gives back the client's own key", async () => {
    tried.add("put").add("get").add("head");
    const put = await a.put("media/one", "a's file");
    expect(put?.key).toBe("media/one");
    await b.put("media/one", "b's file");
    expect(await (await a.get("media/one"))?.text()).toBe("a's file");
    expect(await (await b.get("media/one"))?.text()).toBe("b's file");
    expect((await real.get(`clients/${A}/media/one`))?.key).toBe(`clients/${A}/media/one`);
    const head = await a.head("media/one");
    expect(head?.key).toBe("media/one");
  });

  it("cannot name B's key: not by B's prefix, an absolute key, .. or a backslash", async () => {
    tried.add("delete");
    await b.put("secret", "b's secret");
    for (const key of [
      `../${B}/secret`,
      `media/../../${B}/secret`,
      `/clients/${B}/secret`,
      `clients/${B}/secret`,
      `..\\${B}\\secret`,
      "./secret",
      "",
    ]) {
      const found = await a.get(key).catch((error: unknown) => error);
      if (found instanceof ClientPartError) continue;
      // A key that is allowed lands under A's own prefix, where B's secret is not.
      expect(found, key).toBeNull();
    }
    await expect(a.get(`../${B}/secret`)).rejects.toThrow(ClientPartError);
    await expect(a.delete(["ok", `../${B}/secret`])).rejects.toThrow(ClientPartError);
    expect(await (await b.get("secret"))?.text()).toBe("b's secret");
    await a.delete("secret");
    await a.delete(`clients/${B}/secret`);
    await a.delete([`clients/${B}/secret`]);
    expect(await (await b.get("secret"))?.text()).toBe("b's secret");
  });

  it("lists only its own part: no prefix, startAfter or delimiter reaches above it", async () => {
    tried.add("list");
    await a.put("list/1", "1");
    await a.put("list/2", "2");
    await b.put("list/3", "3");
    const all = await a.list({ prefix: "list/" });
    expect(all.objects.map((o) => o.key)).toEqual(["list/1", "list/2"]);
    const everything = await a.list();
    expect(everything.objects.every((o) => !o.key.startsWith("clients/"))).toBe(true);
    expect(everything.objects.some((o) => o.key === "list/3")).toBe(false);
    await expect(a.list({ prefix: "../" })).rejects.toThrow(ClientPartError);
    await expect(a.list({ prefix: "/" })).rejects.toThrow(ClientPartError);
    const after = await a.list({ startAfter: "zzzz" });
    expect(after.objects).toEqual([]);
    const top = await a.list({ delimiter: "/" });
    expect(top.delimitedPrefixes).toContain("list/");
    expect(top.delimitedPrefixes.every((p) => !p.startsWith("clients/"))).toBe(true);
  });

  it("ties a list cursor to its client: B's cursor, and a raw one, are refused in A", async () => {
    for (let i = 0; i < 3; i++) await b.put(`page/${i}`, String(i));
    const first = await b.list({ prefix: "page/", limit: 1 });
    expect(first.truncated).toBe(true);
    const cursor = first.cursor ?? "";
    expect(cursor.startsWith(`${B}~`)).toBe(true);
    await expect(a.list({ prefix: "page/", cursor })).rejects.toThrow(ClientPartError);
    await expect(a.list({ cursor: cursor.slice(`${B}~`.length) })).rejects.toThrow(ClientPartError);
    // Even a forged one (B's raw cursor re-tied to A) lists only A's part, or is refused by S3.
    const forged = await a
      .list({ cursor: `${A}~${cursor.slice(`${B}~`.length)}` })
      .catch(() => ({ objects: [] }));
    expect(forged.objects.every((o) => !o.key.startsWith("page/"))).toBe(true);
    const second = await b.list({ prefix: "page/", limit: 1, cursor });
    expect(second.objects.map((o) => o.key)).toEqual(["page/1"]);
  });

  it("holds no way back to the real bucket", () => {
    expectNoWayBack(a, real);
    expect(clientKey(A, "x")).toBe(`clients/${A}/x`);
  });

  it("has a cross-client test above for every method: one added with none fails here", () => {
    const methods = Object.keys(a).filter(
      (key) => typeof (a as unknown as Record<string, unknown>)[key] === "function",
    );
    expect(methods.filter((m) => !tried.has(m))).toEqual([]);
  });
});
