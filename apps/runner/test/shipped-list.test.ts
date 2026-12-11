// What a deployment installs as shipped (stage 24, ADR 0422): the packs its product lists
// (COS_PACKS) and the org's own extensions, pinned by hash in BLOBS (COS_ORG_EXTENSIONS).

import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { productById } from "@composable-os/products/built";
import { describe, expect, it, vi } from "vitest";
import {
  devOrgPacks,
  listedPacks,
  orgExtensionsKey,
  packsProblem,
  retiredPacks,
  shippedExtensions,
  UnknownPackError,
} from "../src/extensions/shipped-list.ts";
import { PRODUCT_PACKS, SHIPPED_EXTENSIONS } from "../src/generated/shipped.ts";
import Runner from "../src/runner.ts";

/** The fixture product's packs: the fixture host's default product. */
const FIXTURE_PACKS = productById("fixture")?.packs ?? [];

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function putOrg(
  extensions: { id: string; version: string; files: Record<string, string> }[],
) {
  const text = JSON.stringify({ extensions });
  const hash = await sha256Hex(text);
  await env.BLOBS.put(orgExtensionsKey(hash), text);
  return hash;
}

const renewals = {
  id: "renewals",
  version: "0.1.0",
  files: { "index.ts": "export default {}" },
};

describe("the packs a deployment installs", () => {
  it("the release carries every pack in the repository, Ticketing among them", () => {
    const carried = SHIPPED_EXTENSIONS.map((p) => p.id);
    expect(carried).toEqual(expect.arrayContaining(["deals", "leads", "lifecycle", "ticketing"]));
    // This runner is built for the fixture host (stage 92 Part D): its product's packs are what
    // "*" installs.
    expect([...PRODUCT_PACKS].sort()).toEqual([...FIXTURE_PACKS].sort());
  });

  it('"*" is the release product\'s packs (the fixture\'s); a list is those; "" is none', () => {
    expect(
      listedPacks("*")
        .map((p) => p.id)
        .sort(),
    ).toEqual([...FIXTURE_PACKS].sort());
    expect(
      listedPacks(undefined)
        .map((p) => p.id)
        .sort(),
    ).toEqual([...FIXTURE_PACKS].sort());
    // A fixture deployment has none of Ticketing until a deploy names it.
    expect(listedPacks("*").map((p) => p.id)).not.toContain("ticketing");
    expect(listedPacks("deals, lifecycle").map((p) => p.id)).toEqual(["deals", "lifecycle"]);
    expect(listedPacks("ticketing").map((p) => p.id)).toEqual(["ticketing"]);
    expect(listedPacks("")).toEqual([]);
  });

  it('a listed pack is installed at boot: `optional` holds only for the release product\'s "*"', () => {
    const optional = (value: string, id: string) =>
      listedPacks(value).find((p) => p.id === id)?.optional;
    // The host's own catalogue: lifecycle stays an admin's choice (ADR 0246).
    expect(optional("*", "lifecycle")).toBe(true);
    // A product that names it, or Content and Programs, gets them installed.
    expect(optional("lifecycle", "lifecycle")).toBeUndefined();
    expect(optional("content,programs", "content")).toBeUndefined();
    expect(optional("content,programs", "programs")).toBeUndefined();
  });

  it("a single-client host takes its default product's packs; its COS_PRODUCT var overrides it (stage 81 step 6)", async () => {
    // The fixture host's default product is the fixture (stage 92 Part D): "*" is its packs.
    const fixture = productById("fixture")?.packs ?? [];
    expect((await shippedExtensions({})).map((p) => p.id).sort()).toEqual([...fixture].sort());
    // COS_PRODUCT=fixture-b (the fixture's variant, this suite's catalogue): its packs, every one
    // installed (a product names them).
    const other = productById("fixture-b")?.packs ?? [];
    const listed = await shippedExtensions({ COS_PRODUCT: "fixture-b" });
    expect(listed.map((p) => p.id).sort()).toEqual([...other].sort());
    expect(listed.filter((p) => p.optional)).toEqual([]);
    expect(
      listedPacks("*", { COS_PRODUCT: "fixture-b" })
        .map((p) => p.id)
        .sort(),
    ).toEqual([...other].sort());
    // An explicit list is still the list, whatever the product.
    expect(
      (await shippedExtensions({ COS_PACKS: "deals", COS_PRODUCT: "fixture" })).map((p) => p.id),
    ).toEqual(["deals"]);
  });

  it("a pack the client's product dropped is in the list as retired, after its packs (stage 81 step 4)", async () => {
    const env = { COS_PACKS: "deals", COS_RETIRED_PACKS: "leads, deals, salon" };
    // Leads only: Deals is listed (installed as usual), and a pack the release lacks is left out.
    expect(retiredPacks(env).map((p) => [p.id, p.retired, p.optional])).toEqual([
      ["leads", true, undefined],
    ]);
    const list = await shippedExtensions(env);
    expect(list.map((p) => [p.id, p.retired === true])).toEqual([
      ["deals", false],
      ["leads", true],
    ]);
    expect(retiredPacks({ COS_PACKS: "deals" })).toEqual([]);
  });

  it("a pack the release does not carry is a loud failure, never dropped", async () => {
    expect(() => listedPacks("deals, tickets")).toThrow(UnknownPackError);
    expect(() => listedPacks("tickets")).toThrow(
      /COS_PACKS names the pack tickets, which this release does not carry/,
    );
    expect(packsProblem("tickets")).toMatch(/does not carry/);
    expect(packsProblem("deals")).toBeNull();
    // Nothing is installed from a list that is wrong: the whole read fails.
    await expect(shippedExtensions({ COS_PACKS: "deals,tickets" })).rejects.toThrow(
      UnknownPackError,
    );
  });

  it("the runner's ping fails with it, so /api/health is degraded, and logs it", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const runner = new Runner(createExecutionContext(), { ...env, COS_PACKS: "tickets" } as Env);
    await expect(runner.ping()).rejects.toThrow(/COS_PACKS names the pack tickets/);
    expect(errors.mock.calls.flat().join("\n")).toMatch(
      /cos-runner: COS_PACKS names the pack tickets/,
    );
    errors.mockRestore();
    const fine = new Runner(createExecutionContext(), { ...env, COS_PACKS: "ticketing" } as Env);
    await expect(fine.ping()).resolves.toMatchObject({ ok: true });
  });
});

describe("the org's own extensions", () => {
  it("are read from BLOBS by the pinned hash and installed after the packs", async () => {
    const hash = await putOrg([renewals]);
    const list = await shippedExtensions({
      COS_PACKS: "",
      COS_ORG_EXTENSIONS: hash,
      BLOBS: env.BLOBS,
    });
    expect(list).toEqual([renewals]);
    const withPacks = await shippedExtensions({
      COS_PACKS: "deals",
      COS_ORG_EXTENSIONS: hash,
      BLOBS: env.BLOBS,
    });
    expect(withPacks.map((e) => e.id)).toEqual(["deals", "renewals"]);
  });

  it("keep `optional`, so an admin installs one (local dev's box office, stage 27)", async () => {
    const hash = await putOrg([{ ...renewals, id: "optin", optional: true } as typeof renewals]);
    const list = await shippedExtensions({
      COS_PACKS: "",
      COS_ORG_EXTENSIONS: hash,
      BLOBS: env.BLOBS,
    });
    expect(list).toEqual([{ ...renewals, id: "optin", optional: true }]);
  });

  it("fail closed when the object is not the one the deploy pinned", async () => {
    // A pinned object no call has read yet (a read one is kept for the isolate).
    const hash = await putOrg([{ ...renewals, version: "0.2.0" }]);
    // Someone with access to the bucket replaced it.
    await env.BLOBS.put(orgExtensionsKey(hash), JSON.stringify({ extensions: [] }));
    await expect(shippedExtensions({ COS_ORG_EXTENSIONS: hash, BLOBS: env.BLOBS })).rejects.toThrow(
      /do not match/,
    );
    await expect(
      shippedExtensions({ COS_ORG_EXTENSIONS: "0".repeat(64), BLOBS: env.BLOBS }),
    ).rejects.toThrow(/not in BLOBS/);
  });

  it("may not take a pack's id", async () => {
    const hash = await putOrg([{ ...renewals, id: "deals" }]);
    await expect(
      shippedExtensions({ COS_PACKS: "*", COS_ORG_EXTENSIONS: hash, BLOBS: env.BLOBS }),
    ).rejects.toThrow(/has a pack's id/);
  });

  it("may not take the id of a pack the release carries, even one not listed (ADR 0660)", async () => {
    // Bookings is carried by every release and listed by no product's COS_PACKS here: an org
    // extension holding its id would be keyed as Bookings (its built-in screens, its roles).
    const hash = await putOrg([{ ...renewals, id: "bookings" }]);
    await expect(
      shippedExtensions({ COS_PACKS: "deals", COS_ORG_EXTENSIONS: hash, BLOBS: env.BLOBS }),
    ).rejects.toThrow(/bookings has a pack's id/);
    // Local development alone delivers unlisted packs as org extensions (dev-setup.mjs).
    const dev = await shippedExtensions({
      COS_PACKS: "deals",
      COS_ORG_EXTENSIONS: hash,
      COS_DEV_ORG_PACKS: "1",
      BLOBS: env.BLOBS,
    });
    expect(dev.map((e) => e.id)).toEqual(["deals", "bookings"]);
  });

  it("ignores COS_DEV_ORG_PACKS outside a development build: it fails closed (ADR 0660)", async () => {
    // A var set by hand on a deployed Worker (wrangler deploy --var, the dashboard) is not enough.
    const hash = await putOrg([{ ...renewals, id: "bookings" }]);
    const deployed = {
      COS_PACKS: "deals",
      COS_ORG_EXTENSIONS: hash,
      COS_DEV_ORG_PACKS: "1",
      BLOBS: env.BLOBS,
    };
    await expect(shippedExtensions(deployed, false)).rejects.toThrow(/bookings has a pack's id/);
    expect(devOrgPacks(deployed, false)).toBe(false);
    expect(devOrgPacks({ COS_DEV_ORG_PACKS: "true" }, true)).toBe(false);
    expect(devOrgPacks({}, true)).toBe(false);
    // These tests run as a Vite development build, as `vite dev` does.
    expect(devOrgPacks(deployed)).toBe(true);
  });

  it("are none when nothing is pinned", async () => {
    expect((await shippedExtensions({ COS_PACKS: "" })).length).toBe(0);
  });
});
