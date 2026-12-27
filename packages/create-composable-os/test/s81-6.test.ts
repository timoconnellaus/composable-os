// Stage 81 step 6 (ADR 1002 decision 5): a bespoke product in its own account. A client
// repository's product.ts may define its product's menu (`defineClientProduct({ …, menu })`),
// started with `cos product copy fixture`; `cos deploy` checks it against the release's packs and the
// repository's own extensions, pins it by hash in R2 beside them and names it
// (COS_PRODUCT_DEFINITION, as COS_ORG_EXTENSIONS). Without a menu, nothing is pinned, as today.
//
// Run against the fake Cloudflare API and a fake GitHub serving fixture releases whose client kit
// is the real one (as client-repo.test.ts).
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repositoryPackIds } from "@composable-os/product/packs";
import type { KitProduct, Product } from "@composable-os/products";
import { PRODUCTS, releasedProducts } from "@composable-os/products/built";

const fixture = PRODUCTS.fixture as Product;

import { buildFixtureRelease } from "@composable-os/release/testing";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectClientKit } from "../../../scripts/release/client-kit.ts";
import { loadClientProduct } from "../src/client-repo.ts";
import { runIn, startWorld, type World } from "./world.ts";

const here = import.meta.dirname;
const root = join(here, "..", "..", "..");
const scratchRoot = join(here, ".scratch-s81-6");
mkdirSync(scratchRoot, { recursive: true });
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

let world: World;
let cwd = "";
const cos = (...argv: string[]) => runIn(world, ...argv, ...(cwd ? ["--dir", cwd] : []));

beforeEach(async () => {
  world = await startWorld();
  cwd = "";
});
afterEach(() => world.server.close());

/** A release whose kit's products.json carries `products` (the build's catalogue unless given). */
async function publish(version: string, products: Record<string, KitProduct> = releasedProducts()) {
  const client = Object.fromEntries(
    [...collectClientKit(root, repositoryPackIds(root), { products })].map(([p, b]) => [
      p,
      decode(b),
    ]),
  );
  await world.github.publish(await buildFixtureRelease({ version, client }));
}

/** A created repo with a stand-in build of its web app (vite is not run in these tests). */
async function created(): Promise<string> {
  const dir = join(mkdtempSync(join(scratchRoot, "repo-")), "studio");
  const made = await runIn(world, "create", dir, "--label", "Studio", "--version", "1.0.0");
  expect(made.code, made.output).toBe(0);
  const server = join(dir, "apps", "web", "dist", "server");
  mkdirSync(join(dir, "apps", "web", "dist", "client"), { recursive: true });
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, "index.js"), "export default { fetch: () => new Response('x') };");
  writeFileSync(
    join(server, "wrangler.json"),
    JSON.stringify({
      name: "studio-web",
      main: "index.js",
      compatibility_date: "2026-10-01",
      services: [{ binding: "HOST", service: "studio-app", entrypoint: "ClientApp" }],
      assets: { directory: "../client" },
    }),
  );
  writeFileSync(join(dir, "apps", "web", "dist", "client", "favicon.svg"), "<svg/>");
  cwd = dir;
  return dir;
}

const read = (dir: string, path: string) => readFileSync(join(dir, path), "utf8");

/** product.ts with these packs and, when given, this menu (null takes the menu out). */
function setProduct(dir: string, packs: string[], menu?: unknown) {
  let text = read(dir, "product.ts").replace(/\n {2}menu: .*,\n/, "\n");
  text = text.replace(/packs: \[[^\]]*\],/, `packs: ${JSON.stringify(packs)},`);
  if (menu !== undefined && menu !== null) {
    text = text.replace(/(packs: \[[^\]]*\],)/, `$1\n  menu: ${JSON.stringify(menu)},`);
  }
  writeFileSync(join(dir, "product.ts"), text);
}

/** The fixture's menu, made the studio's own: Members renamed Clients, Bookings before Jobs. */
function studioMenu() {
  const menu = structuredClone(fixture.menu) as Product["menu"];
  for (const place of menu.places) if (place.key === "members") place.label = "Clients";
  const admin = menu.menus.admin ?? [];
  const bookings = admin.indexOf("bookings");
  admin.splice(bookings, 1);
  admin.splice(admin.indexOf("jobs"), 0, "bookings");
  return menu;
}

/** An own extension with one kind of record, in extensions/<id>. */
function ownExtension(dir: string, id: string) {
  const at = join(dir, "extensions", id);
  mkdirSync(at, { recursive: true });
  writeFileSync(
    join(at, "package.json"),
    JSON.stringify({ name: `@studio/${id}`, version: "1.0.0", private: true, type: "module" }),
  );
  writeFileSync(
    join(at, "index.ts"),
    `import { defineExtension } from "@composable-os/sdk";

export default defineExtension({
  id: "${id}",
  version: "1.0.0",
  contractVersion: 1,
  objects: {
    lesson: {
      label: "Private lesson",
      plural: "Private lessons",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
});
`,
  );
}

const appVar = (name: string) =>
  (world.cf.liveBinding("studio-app", name)?.text as string | undefined) ?? "";

/** The objects in the host's BLOBS bucket whose key names this hash. */
const pinned = (hash: string) =>
  [...world.cf.r2Objects.entries()].filter(
    ([key]) => key.startsWith("studio-blobs/") && key.includes(hash),
  );

describe("cos product copy", () => {
  it("cos product copy fixture writes the fixture's menu into product.ts, which still loads", async () => {
    await publish("1.0.0");
    const dir = await created();
    const copied = await cos("product", "copy", "fixture");
    expect(copied.code, copied.output).toBe(0);
    expect(read(dir, "product.ts")).toContain("menu");
    const product = (await loadClientProduct(dir)) as { menu?: unknown };
    expect(product.menu).toEqual(JSON.parse(JSON.stringify(fixture.menu)));
  });

  it("cos product copy of a product the release does not have is refused, and product.ts is left", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect((await cos("product", "copy", "fixture")).code).toBe(0);
    const before = read(dir, "product.ts");
    expect(before).toContain("menu");
    const copied = await cos("product", "copy", "salon");
    expect(copied.code).not.toBe(0);
    expect(copied.output).toContain("salon");
    expect(read(dir, "product.ts")).toBe(before);
  });

  it("copies from the products of the release the repo is on, never from cos's own (stage 92 Part B)", async () => {
    // A release that carries a product this cos was not built with, and not the fixture.
    const { fixture: carried } = releasedProducts();
    await publish("1.0.0", { salon: { ...(carried as KitProduct), label: "Salon" } });
    const dir = await created();
    const refused = await cos("product", "copy", "fixture");
    expect(refused.code).not.toBe(0);
    expect(refused.output).toContain('ships no product "fixture" at 1.0.0 (it ships salon)');
    const copied = await cos("product", "copy", "salon");
    expect(copied.code, copied.output).toBe(0);
    expect(copied.output).toContain("Copied the Salon product's menu");
    const product = (await loadClientProduct(dir)) as { menu?: unknown };
    expect(product.menu).toEqual(JSON.parse(JSON.stringify(fixture.menu)));
  });

  it("says a release whose kit carries no menus is too old to copy from, and changes nothing", async () => {
    // products.json as a kit from before stage 92 wrote it: packs, retired packs and parts only.
    const { fixture: carried } = releasedProducts();
    const { packs, retired, features } = carried as KitProduct;
    await publish("1.0.0", {
      fixture: { packs, ...(retired ? { retired } : {}), ...(features ? { features } : {}) },
    });
    const dir = await created();
    const before = read(dir, "product.ts");
    const copied = await cos("product", "copy", "fixture");
    expect(copied.code).not.toBe(0);
    expect(copied.output).toContain("too old to copy a product from");
    expect(read(dir, "product.ts")).toBe(before);
  });
});

describe("cos deploy with a bespoke menu", () => {
  it("pins the product's menu by hash in the host's BLOBS and names it on the app", async () => {
    await publish("1.0.0");
    const dir = await created();
    const menu = studioMenu();
    setProduct(dir, [...fixture.packs], menu);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    const hash = appVar("COS_PRODUCT_DEFINITION");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const objects = pinned(hash);
    expect(objects).toHaveLength(1);
    const [, bytes] = objects[0] as [string, Uint8Array];
    // Pinned: the bytes are what the hash names.
    expect(sha256(bytes)).toBe(hash);
    const stored = JSON.parse(decode(bytes)) as { menu: unknown; packs: string[] };
    expect(stored.menu).toEqual(JSON.parse(JSON.stringify(menu)));
    expect(stored.packs).toEqual(expect.arrayContaining([...fixture.packs]));
  });

  it("a second deploy of the same menu names the same hash and pins it once", async () => {
    await publish("1.0.0");
    const dir = await created();
    setProduct(dir, [...fixture.packs], studioMenu());
    expect((await cos("deploy", "--skip-build", "--no-typecheck")).code).toBe(0);
    const first = appVar("COS_PRODUCT_DEFINITION");
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(appVar("COS_PRODUCT_DEFINITION")).toBe(first);
    expect(pinned(first)).toHaveLength(1);
  });

  it("refuses a menu naming a pack product.ts does not list, before any call to Cloudflare", async () => {
    await publish("1.0.0");
    const dir = await created();
    // The fixture's menu holds Jobs' lists; this product does not list Jobs.
    setProduct(
      dir,
      fixture.packs.filter((p) => p !== "jobs"),
      fixture.menu,
    );
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code).toBe(1);
    expect(deployed.output).toContain("jobs");
    expect(world.cf.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(world.cf.scripts.has("studio-app")).toBe(false);
  });

  it("accepts a menu that holds the repository's own extension's list", async () => {
    await publish("1.0.0");
    const dir = await created();
    ownExtension(dir, "studio");
    const menu = studioMenu();
    menu.places.push({
      key: "lessons",
      label: "Lessons",
      icon: "graduation-cap",
      holds: [{ list: "studio.lesson" }],
    });
    menu.menus.admin = [...(menu.menus.admin ?? []), "lessons"];
    // A menu in slices files every place in one (stage 86): Lessons is a slice of its own.
    menu.slices?.push({
      key: "lessons",
      label: "Lessons",
      icon: "graduation-cap",
      places: ["lessons"],
    });
    // And its side menu has a page for everything the places hold (ADR 2700).
    const { sideMenu } = menu;
    if (!sideMenu?.roles.admin) throw new Error("the fixture has a side menu, with an admin's");
    sideMenu.areas.push({
      key: "lessons",
      label: "Lessons",
      icon: "graduation-cap",
      pages: [{ key: "allLessons", label: "Lessons", holds: [{ list: "studio.lesson" }] }],
    });
    sideMenu.roles.admin.areas = [...sideMenu.roles.admin.areas, "lessons"];
    setProduct(dir, [...fixture.packs], menu);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    const hash = appVar("COS_PRODUCT_DEFINITION");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    // Pinned beside the own extension, which is pinned as before.
    expect(world.cf.liveBinding("studio-runner", "COS_ORG_EXTENSIONS")?.text).toMatch(
      /^[0-9a-f]{64}$/,
    );
    const [, bytes] = pinned(hash)[0] as [string, Uint8Array];
    const stored = JSON.parse(decode(bytes)) as { menu: { places: { key: string }[] } };
    expect(stored.menu.places.map((p) => p.key)).toContain("lessons");
  });

  it("without a menu nothing is pinned; taking the menu out clears what the host reads", async () => {
    await publish("1.0.0");
    const dir = await created();
    setProduct(dir, [...fixture.packs], studioMenu());
    expect((await cos("deploy", "--skip-build", "--no-typecheck")).code).toBe(0);
    expect(appVar("COS_PRODUCT_DEFINITION")).toMatch(/^[0-9a-f]{64}$/);
    // The menu taken out: the product is its packs, with a menu from their suggestions, as today.
    setProduct(dir, [...fixture.packs], null);
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(appVar("COS_PRODUCT_DEFINITION")).toBe("");
  });
});
