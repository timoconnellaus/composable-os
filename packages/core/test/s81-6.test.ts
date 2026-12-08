// Stage 81 step 6 (ADR 1002 decision 5): the host reads a bespoke product. A client repository's
// `cos deploy` pins its product (id, label, packs, menu: the Product shape) by sha256 in the
// host's BLOBS bucket and names it with COS_PRODUCT_DEFINITION. A single-client deployment is
// given its environment once per isolate (`setDeployedProduct`, which may be awaited); the host
// reads the pinned product, checks it against what is installed, and builds menus from it.
//
// The bucket here answers for any key that names the hash, so the test fixes the object's shape
// (the product as JSON, its bytes hashing to the var) and not where in BLOBS it is kept.
import { env } from "cloudflare:workers";
import type { Product } from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { screenGateFingerprint, toManifest } from "@composable-os/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  invoke,
  PRODUCT_VAR,
  setBuiltScreens,
  setDeployedProduct,
} from "../src/index.ts";
import type { MyPlaces } from "../src/operations/places.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

const fixture = PRODUCTS.fixture as Product;

const NOW = new Date().toISOString();
const manifests = releasePackExtensions.map((e) => toManifest(e));
const BUILT = Object.fromEntries(
  manifests.flatMap((m) => {
    const fingerprint = screenGateFingerprint(m);
    return fingerprint ? [[m.id, fingerprint]] : [];
  }),
);

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A BLOBS bucket holding `bytes` under any key naming `hash`. */
function bucketWith(hash: string, bytes: Uint8Array) {
  const body = () => ({
    key: hash,
    size: bytes.byteLength,
    arrayBuffer: async () => bytes.slice().buffer,
    text: async () => new TextDecoder().decode(bytes),
    json: async () => JSON.parse(new TextDecoder().decode(bytes)),
    body: new Response(bytes).body,
  });
  return {
    get: async (key: string) => (key.includes(hash) ? body() : null),
    head: async (key: string) => (key.includes(hash) ? { key, size: bytes.byteLength } : null),
  };
}

/** The fixture's menu made a studio's own: Members renamed Clients, Bookings before Jobs. */
function studio(label = "Clients") {
  const menu = structuredClone(fixture.menu) as Product["menu"];
  for (const place of menu.places) if (place.key === "members") place.label = label;
  const admin = menu.menus.admin ?? [];
  admin.splice(admin.indexOf("bookings"), 1);
  admin.splice(admin.indexOf("jobs"), 0, "bookings");
  return { id: "studio", label: "Studio", packs: [...fixture.packs], menu };
}

/** A single-client deployment whose COS_PRODUCT_DEFINITION pins these bytes under this hash. */
async function deployWith(hash: string, bytes: Uint8Array) {
  await setDeployedProduct({
    COS_PRODUCT_DEFINITION: hash,
    BLOBS: bucketWith(hash, bytes),
  } as never);
}

let owner: ActingUser;
const placesOf = async () =>
  (await invoke("places.mine", {}, context(owner))) as unknown as MyPlaces;
const labels = (answer: MyPlaces) => answer.places.map((p) => p.label);

beforeAll(async () => {
  setBuiltScreens(BUILT);
  owner = await createUser("admin");
  await env.DB.prepare("DELETE FROM core_extensions").run();
  for (const id of fixture.packs) {
    const manifest = manifests.find((m) => m.id === id);
    if (!manifest) throw new Error(`no pack ${id}`);
    await db.query
      .insertInto("core_extensions")
      .values({
        id,
        source: "shipped",
        status: "active",
        version: manifest.version,
        commit_oid: "test",
        manifest: JSON.stringify(manifest),
        user_id: owner.id,
        installed_at: NOW,
        updated_at: NOW,
      } as never)
      .execute();
  }
});
afterEach(() => setDeployedProduct(null));
afterAll(() => setBuiltScreens(null));

describe("a bespoke product pinned by its repository's deploy", () => {
  it("is the menu an admin gets: its own words and its own order", async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(studio()));
    await deployWith(await sha256Hex(bytes), bytes);
    const answer = labels(await placesOf());
    expect(answer).toContain("Clients");
    expect(answer).not.toContain("Members");
    expect(answer.indexOf("Bookings")).toBeGreaterThanOrEqual(0);
    expect(answer.indexOf("Bookings")).toBeLessThan(answer.indexOf("Jobs"));
  });

  it("is never read when its bytes do not match the hash the deployment names", async () => {
    const real = new TextEncoder().encode(JSON.stringify(studio()));
    const hash = await sha256Hex(real);
    await deployWith(hash, real);
    expect(labels(await placesOf())).toContain("Clients");
    // The same hash, other bytes: what the deploy pinned is not what the bucket holds.
    setDeployedProduct(null);
    const tampered = new TextEncoder().encode(JSON.stringify(studio("Tampered")));
    try {
      await deployWith(hash, tampered);
    } catch {
      // Refusing at the isolate's start is one way to fail closed.
    }
    const answer = await placesOf().catch(() => null);
    if (answer) expect(labels(answer)).not.toContain("Tampered");
  });

  it("without one, the menu is the named product's, as today", async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(studio()));
    await deployWith(await sha256Hex(bytes), bytes);
    expect(labels(await placesOf())).toContain("Clients");
    // A deployment with no COS_PRODUCT_DEFINITION, naming the fixture: the fixture's own menu.
    await setDeployedProduct({ [PRODUCT_VAR]: "fixture" });
    const answer = labels(await placesOf());
    expect(answer).toContain("Members");
    expect(answer).not.toContain("Clients");
    expect(answer.indexOf("Jobs")).toBeLessThan(answer.indexOf("Bookings"));
  });
});
