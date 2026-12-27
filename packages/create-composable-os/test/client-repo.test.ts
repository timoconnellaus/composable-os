// Stage 24: `cos` in a company's own repository, against the fake Cloudflare API and a fake GitHub
// serving fixture releases whose client kit is the real one (scripts/release/client-kit.ts).
//
// - 1 (deploy part): `cos create` then `cos deploy` yields a host and a web app bound to it. The
//   sign-in on the web app's hostname is apps/app/test/company-web.test.ts, which runs the
//   template's own host module against the real host.
// - 2: `cos init` in an Astro-on-a-Worker repo with its own database and an Expo app adds only its
//   files, shows every change to one that exists, and afterwards both apps' calls compile, typed.
// - 3 (config part): a web app with a database binding of its own is refused.
// - 7: a product with no packs deploys a host told to install none.
// - 8: an org extension is installed by deploy (pinned in BLOBS); a failing one stops the deploy
//   with nothing changed.
// - 10: `cos add` copies a block from the matching release and writes the lock; `cos diff` shows
//   upstream changes without touching a local edit.
// - 11: `cos upgrade` to a release that changes an operation reports the type error and deploys
//   nothing.
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { repositoryPackIds } from "@composable-os/product/packs";
import { releasedProducts } from "@composable-os/products/built";
import { buildFixtureRelease } from "@composable-os/release/testing";
import ts from "typescript";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectClientKit } from "../../../scripts/release/client-kit.ts";
import { HOST_MODULES } from "../src/host-modules.ts";
import { runIn, startWorld, type World } from "./world.ts";

const here = import.meta.dirname;
const root = join(here, "..", "..", "..");
// Scratch repos inside the package, so module resolution finds the workspace packages.
const scratchRoot = join(here, ".scratch");
mkdirSync(scratchRoot, { recursive: true });
afterAll(() => rmSync(scratchRoot, { recursive: true, force: true }));
const scratch = () => mkdtempSync(join(scratchRoot, "repo-"));

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

/** The real client kit, as a release builds it (every pack carried), with `change` applied. */
function kit(change: (files: Record<string, string>) => void = () => {}) {
  const files = Object.fromEntries(
    [...collectClientKit(root, repositoryPackIds(root), { products: releasedProducts() })].map(
      ([p, b]) => [p, decode(b)],
    ),
  );
  // A block, so cos add and cos diff have one to work on in every fixture release.
  files["blocks/greeting/block.json"] = JSON.stringify({
    name: "greeting",
    pack: null,
    skin: "web",
    operations: ["me.get"],
    files: ["greeting.tsx"],
    dependsOn: [],
  });
  files["blocks/greeting/greeting.tsx"] =
    "export function Greeting({ name }: { name: string }) {\n  return <p>Hello, {name}</p>;\n}\n";
  change(files);
  return files;
}

let world: World;
let cwd = "";
const cos = (...argv: string[]) => runIn(world, ...argv, ...(cwd ? ["--dir", cwd] : []));

beforeEach(async () => {
  world = await startWorld();
  cwd = "";
});
afterEach(() => world.server.close());

async function publish(
  version: string,
  change?: (files: Record<string, string>) => void,
  options: { clientGatekeepers?: boolean } = {},
) {
  await world.github.publish(
    await buildFixtureRelease({ version, client: kit(change), ...options }),
  );
}

/** A created repo with a stand-in build of its web app (vite is not run in these tests). */
async function created(): Promise<string> {
  const dir = join(scratch(), "shop");
  const made = await runIn(world, "create", dir, "--label", "Shop", "--version", "1.0.0");
  expect(made.code, made.output).toBe(0);
  const server = join(dir, "apps", "web", "dist", "server");
  mkdirSync(join(dir, "apps", "web", "dist", "client"), { recursive: true });
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, "index.js"), "export default { fetch: () => new Response('shop') };");
  writeFileSync(
    join(server, "wrangler.json"),
    JSON.stringify({
      name: "shop-web",
      main: "index.js",
      compatibility_date: "2026-10-01",
      services: [{ binding: "HOST", service: "shop-app", entrypoint: "ClientApp" }],
      assets: { directory: "../client" },
    }),
  );
  writeFileSync(join(dir, "apps", "web", "dist", "client", "favicon.svg"), "<svg/>");
  cwd = dir;
  return dir;
}

const read = (dir: string, path: string) => readFileSync(join(dir, path), "utf8");
const mutating = () => world.cf.calls.filter((c) => c.method !== "GET");

describe("cos create", () => {
  it("writes a client repo from the release's template, named for it", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect(read(dir, "product.ts")).toContain('platform: { version: "1.0.0", release: "demo"');
    expect(read(dir, "product.ts")).toContain('id: "shop"');
    const web = JSON.parse(read(dir, "apps/web/package.json"));
    expect(web.name).toBe("shop-web");
    expect(web.dependencies["@composable-os/client"]).toBe("1.0.0");
    const wrangler = read(dir, "apps/web/wrangler.jsonc");
    expect(wrangler).toContain('"name": "shop-web"');
    // Bound to the host as `cos deploy` names it for this product (issue #155).
    expect(wrangler).toContain('"service": "shop-app", "entrypoint": "ClientApp"');
    expect(wrangler).not.toMatch(/d1_databases|r2_buckets|kv_namespaces/);
    expect(read(dir, ".gitignore")).toContain("node_modules");
    expect(existsSync(join(dir, "skills", "start-client-app", "SKILL.md"))).toBe(true);
    // The typed client is generated for this product: no pack is on, so no pack's tools.
    const client = read(dir, "apps/web/src/client/customer.ts");
    expect(client).toContain('"me.get"');
    expect(client).not.toContain("x.deals.");
    expect(read(dir, "AGENTS.md")).toContain("Never open a database");
  });

  it("adds the Expo app with --with-mobile, on the same typed client (criterion 5's template)", async () => {
    await publish("1.0.0");
    const plain = join(scratch(), "plain");
    expect((await runIn(world, "create", plain)).code).toBe(0);
    expect(existsSync(join(plain, "apps", "mobile"))).toBe(false);
    const dir = join(scratch(), "gym");
    const made = await runIn(world, "create", dir, "--with-mobile", "--label", "Gym");
    expect(made.code, made.output).toBe(0);
    expect(read(dir, "product.ts")).toContain('mobile: {\n    dir: "apps/mobile",');
    // The app's store identity is there to fill in (stage 63).
    expect(read(dir, "product.ts")).toContain("// app: {");
    const mobilePackage = JSON.parse(read(dir, "apps/mobile/package.json"));
    expect(mobilePackage.name).toBe("gym-mobile");
    // The copied Account tab's blocks import packages of their own (native-base's icons): each
    // block.json's packages are in the app's dependencies, so pnpm install brings them.
    const lock = JSON.parse(read(dir, "blocks.lock.json")) as Record<string, unknown>;
    expect(Object.keys(lock)).toContain("native-base");
    for (const block of Object.keys(lock)) {
      const manifest = JSON.parse(
        readFileSync(join(here, "../../../blocks", block, "block.json"), "utf8"),
      ) as { packages?: Record<string, string> };
      for (const [name, range] of Object.entries(manifest.packages ?? {})) {
        expect(mobilePackage.dependencies[name], `${block}: ${name}`).toBe(
          name.startsWith("@composable-os/") ? "1.0.0" : range,
        );
      }
    }
    // The app's identity comes from product.ts through app.config.ts (stage 63): no app.json.
    expect(existsSync(join(dir, "apps/mobile/app.json"))).toBe(false);
    expect(read(dir, "apps/mobile/app.config.ts")).toContain('from "../../product.ts"');
    expect(existsSync(join(dir, ".github/workflows/app.yml"))).toBe(true);
    expect(existsSync(join(plain, ".github/workflows/app.yml"))).toBe(false);
    expect(read(dir, "apps/mobile/src/client/customer.ts")).toBe(
      read(dir, "apps/web/src/client/customer.ts"),
    );
  });

  it("adds the TV app with --with-tv: its folder, its id in product.ts, its scripts (stage 83 step 6)", async () => {
    // The release carries the Gradle wrapper as bytes, as a real release's tar does.
    const jarPath = "template/apps/tv-android/gradle/wrapper/gradle-wrapper.jar";
    const jar = readFileSync(
      join(root, "templates/client/apps/tv-android/gradle/wrapper/gradle-wrapper.jar"),
    );
    await world.github.publish(
      await buildFixtureRelease({ version: "1.0.0", client: { ...kit(), [jarPath]: jar } }),
    );
    const plain = join(scratch(), "plain");
    expect((await runIn(world, "create", plain)).code).toBe(0);
    expect(existsSync(join(plain, "apps", "tv-android"))).toBe(false);
    expect(read(plain, "product.ts")).not.toContain("tv:");
    expect(JSON.parse(read(plain, "package.json")).scripts["tv:build"]).toBeUndefined();

    const dir = join(scratch(), "my-gym");
    const made = await runIn(world, "create", dir, "--with-tv", "--label", "My Gym");
    expect(made.code, made.output).toBe(0);
    expect(read(dir, "product.ts")).toContain(
      'tv: { dir: "apps/tv-android", ids: { android: "com.example.my_gym.tv" } },',
    );
    const scripts = JSON.parse(read(dir, "package.json")).scripts;
    expect(scripts["tv:build"]).toBe("node apps/tv-android/tv.mjs build");
    expect(scripts["tv:install"]).toBe("node apps/tv-android/tv.mjs install");
    // The wrapper as the template has it, byte for byte, and runnable as ./gradlew.
    expect(
      readFileSync(join(dir, "apps/tv-android/gradle/wrapper/gradle-wrapper.jar")).equals(jar),
    ).toBe(true);
    expect(statSync(join(dir, "apps/tv-android/gradlew")).mode & 0o111).not.toBe(0);
    expect(existsSync(join(dir, "apps/tv-android/.gitignore"))).toBe(true);
    expect(
      existsSync(
        join(dir, "apps/tv-android/app/src/main/java/dev/composableos/tv/MainActivity.kt"),
      ),
    ).toBe(true);
    // Its id, name and address from product.ts, written by cos (no desk yet: an empty address).
    expect(read(dir, "apps/tv-android/tv.properties")).toContain(
      "environments=live\nlive.applicationId=com.example.my_gym.tv\nlive.name=My Gym\nlive.url=\n",
    );
  });

  it("refuses a folder that is not empty", async () => {
    await publish("1.0.0");
    const dir = scratch();
    writeFileSync(join(dir, "x"), "");
    expect((await runIn(world, "create", dir)).code).toBe(1);
  });
});

describe("cos deploy", () => {
  it("deploys the host from the release and the web app bound to it (criteria 1 and 7)", async () => {
    await publish("1.0.0");
    await created();
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    // The host is named for the client's product (issue #155), not the release's (demo-*).
    for (const worker of ["shop-app", "shop-runner", "shop-web"]) {
      expect(world.cf.scripts.has(worker), worker).toBe(true);
    }
    expect(world.cf.scripts.has("demo-app")).toBe(false);
    // One binding, to the host's ClientApp entrypoint, and nothing else.
    expect(world.cf.liveBinding("shop-web", "HOST")).toEqual({
      type: "service",
      name: "HOST",
      service: "shop-app",
      entrypoint: "ClientApp",
    });
    // No pack listed: the runner is told to install none (base records only).
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("");
    expect(deployed.output).toContain("Web app: https://shop-web.acme.workers.dev");
  });

  it("names the host for the client's product at its first install, and the label (issue #155)", async () => {
    await publish("1.0.0");
    await created();
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    // Every Worker and resource takes the client's names; the release (demo-*) is unchanged.
    expect([...world.cf.hyperdrive.values()].some((d) => d.name === "shop")).toBe(true);
    expect([...world.cf.hyperdrive.values()].some((d) => d.name === "demo")).toBe(false);
    expect([...world.cf.scripts.keys()].filter((n) => n.startsWith("demo-"))).toEqual([]);
    // The product's label, for every surface that shows its name, on the app and the runner.
    expect(world.cf.liveBinding("shop-app", "COS_PRODUCT_LABEL")?.text).toBe("Shop");
    expect(world.cf.liveBinding("shop-runner", "COS_PRODUCT_LABEL")?.text).toBe("Shop");
    // A second deploy finds the host under its own names and keeps them.
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect([...world.cf.hyperdrive.values()].filter((d) => d.name === "shop")).toHaveLength(1);
    expect([...world.cf.scripts.keys()].filter((n) => n.startsWith("demo-"))).toEqual([]);
  });

  it("product.ts's location hint goes to the first install's R2 only (ADR 0580)", async () => {
    await publish("1.0.0");
    const dir = await created();
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    // No location in product.ts: no hint, and the installer asks nothing.
    expect(world.cf.creates.map((c) => c.locationHint)).toEqual([undefined]);
    // Added later: the host exists, so nothing is moved or sent, and the deploy says so.
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(/(packs: \[[^\]]*\],)/, '$1\n  location: "oc",'),
    );
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(again.output).toContain("a setting cannot move them");
    expect(world.cf.creates).toHaveLength(1);
  });

  it("a new host from a product.ts with location oc is created with the hint", async () => {
    await publish("1.0.0");
    const dir = await created();
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(/(packs: \[[^\]]*\],)/, '$1\n  location: "oc",'),
    );
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.creates).toEqual([{ type: "r2", name: "shop-blobs", locationHint: "oc" }]);
  });

  it("keeps the names of a host deployed before client names, and never renames it (ADR 0193)", async () => {
    await publish("1.0.0");
    await created();
    // A host installed from the release with its own names, as every deploy did before #155.
    const installed = await cos(
      "install",
      "--host",
      "demo",
      "--version",
      "1.0.0",
      "--yes",
      "--packs",
      "",
    );
    expect(installed.code, installed.output).toBe(0);
    expect(world.cf.scripts.has("demo-app")).toBe(true);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.scripts.has("shop-app")).toBe(false);
    expect([...world.cf.hyperdrive.values()].some((d) => d.name === "shop")).toBe(false);
    expect(world.cf.liveBinding("shop-web", "HOST")?.service).toBe("demo-app");
    // The label still reaches it: it is not a name.
    expect(world.cf.liveBinding("demo-app", "COS_PRODUCT_LABEL")?.text).toBe("Shop");
  });

  it("refuses a web app with a database of its own (criterion 3)", async () => {
    await publish("1.0.0");
    const dir = await created();
    const config = join(dir, "apps", "web", "dist", "server", "wrangler.json");
    const built = JSON.parse(readFileSync(config, "utf8"));
    writeFileSync(config, JSON.stringify({ ...built, d1_databases: [{ binding: "DB" }] }));
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code).toBe(1);
    expect(deployed.output).toContain("never opens a database");
    expect(world.cf.scripts.has("shop-web")).toBe(false);
  });

  it("installs the org's own extension, pinned in BLOBS (criterion 8)", async () => {
    await publish("1.0.0");
    const dir = await created();
    cpSync(join(root, "packs", "lifecycle"), join(dir, "extensions", "lifecycle"), {
      recursive: true,
      filter: (src) => !src.includes("node_modules"),
    });
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    const hash = world.cf.liveBinding("shop-runner", "COS_ORG_EXTENSIONS")?.text ?? "";
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const stored = world.cf.r2Objects.get(`shop-blobs/org-extensions/${hash}.json`);
    const parsed = JSON.parse(decode(stored ?? new Uint8Array()));
    expect(parsed.extensions.map((e: { id: string }) => e.id)).toEqual(["lifecycle"]);
    expect(Object.keys(parsed.extensions[0].files)).toContain("index.ts");
  });

  it("stops before anything changes when an extension fails cos ext check (criterion 8)", async () => {
    await publish("1.0.0");
    const dir = await created();
    mkdirSync(join(dir, "extensions", "broken"), { recursive: true });
    writeFileSync(
      join(dir, "extensions", "broken", "index.ts"),
      'import { defineExtension } from "@composable-os/sdk";\nexport default defineExtension({ id: "Broken!", version: "1", objects: {} } as never);\n',
    );
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code).toBe(1);
    expect(deployed.output).toContain("nothing was deployed");
    expect(world.cf.calls).toEqual([]);
  });

  it("refuses a pack the release does not have, with no call to Cloudflare", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["deals"]\n';
    });
    const dir = await created();
    setPacks(dir, ["tickets"]);
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code).toBe(1);
    expect(deployed.output).toContain("Demo 1.0.0 does not carry the pack tickets");
    expect(world.cf.calls).toEqual([]);
  });

  it("deploys a host told to install a pack the release carries (Ticketing)", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["ticketing"]);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    // The release carries it (its runner bundles every pack: apps/runner/test/shipped-list.test.ts,
    // where COS_PACKS=ticketing installs exactly Ticketing), and the runner is told to install it.
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("ticketing");
    // Content and Programs too, though their packages say optional: the runner installs every
    // pack an explicit COS_PACKS names (apps/runner/test/listed-packs.test.ts, ADR 0420).
    setPacks(dir, ["ticketing", "content", "bookings", "programs"]);
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe(
      "ticketing,content,bookings,programs",
    );
  });

  it("installs the packs a listed pack requires with it (Memberships and Programs: Bookings)", async () => {
    await publish("1.0.0");
    const dir = await created();
    // Courses requires nothing (stage 78 step 6): alone, it brings nothing and nothing is said.
    setPacks(dir, ["courses"]);
    const alone = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(alone.code, alone.output).toBe(0);
    expect(alone.output).not.toContain("too: a pack product.ts lists requires");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("courses");
    // Two that require the same one bring it once.
    setPacks(dir, ["courses", "memberships", "programs"]);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(deployed.output).toContain("Installing bookings too");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe(
      "courses,memberships,programs,bookings",
    );
    // Listed already, nothing is brought or said.
    setPacks(dir, ["content", "bookings", "programs", "courses"]);
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(again.output).not.toContain("too: a pack product.ts lists requires");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe(
      "content,bookings,programs,courses",
    );
  });

  it("brings Bookings with Programs, and nothing with Bookings: a general pack requires no domain pack (ADR 0980)", async () => {
    await publish("1.0.0");
    const dir = await created();
    // A gym's training only: Programs, a domain pack, brings Bookings for its class types.
    setPacks(dir, ["programs"]);
    const programs = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(programs.code, programs.output).toBe(0);
    expect(programs.output).toContain("Installing bookings too");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("programs,bookings");
    // A business that is not a gym: Bookings alone brings no Programs.
    setPacks(dir, ["bookings"]);
    const bookings = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(bookings.code, bookings.output).toBe(0);
    expect(bookings.output).not.toContain("too: a pack product.ts lists requires");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("bookings");
    // Memberships brings Bookings, and no Programs either.
    setPacks(dir, ["memberships"]);
    const memberships = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(memberships.code, memberships.output).toBe(0);
    expect(memberships.output).toContain("Installing bookings too");
    expect(world.cf.liveBinding("shop-runner", "COS_PACKS")?.text).toBe("memberships,bookings");
  });

  it("trusts only packs.json: a tool in the contract does not make a pack carried", async () => {
    // A release built before every pack was carried: its runner had the CRM's three packs, while
    // its contract (the union over the repository) already named Ticketing's tools.
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["deals","leads","lifecycle"]\n';
      expect(files["contract/customer.json"]).toContain('"x.ticketing.');
    });
    const dir = await created();
    setPacks(dir, ["ticketing"]);
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(1);
    expect(deployed.output).toContain("does not carry the pack ticketing");
    expect(world.cf.calls).toEqual([]);
  });
});

// Stage 81 step 6 (ADR 1002): a bespoke product in its own account. `cos product copy gym` starts
// product.ts's menu from the gym's; `cos deploy` checks it against the release's packs and the
// repository's own extensions, pins it by hash in BLOBS beside them and names it on the host.
describe("a bespoke product's menu", () => {
  const definitionOf = (hash: string) =>
    JSON.parse(
      decode(
        world.cf.r2Objects.get(`shop-blobs/product-definitions/${hash}.json`) ?? new Uint8Array(),
      ),
    );
  const pinned = (): string =>
    String(world.cf.liveBinding("shop-app", "COS_PRODUCT_DEFINITION")?.text ?? "");

  it("cos product copy gym writes the gym's menu and packs into product.ts", async () => {
    await publish("1.0.0");
    const dir = await created();
    const copied = await cos("product", "copy", "gym");
    expect(copied.code, copied.output).toBe(0);
    expect(copied.output).toContain("Copied the Gym product's menu");
    const text = read(dir, "product.ts");
    expect(text).toContain("menu:");
    expect(text).toContain('"label": "Classes"');
    expect(text).toContain('packs: ["bookings","community","content","courses"');
    // And its staff theme (ADR 1041 as amended 2026-12-11), which the host and the phone wear.
    expect(text).toContain('theme: "Gym",');
    expect(copied.output).toContain("Its staff apps wear its theme too: Gym.");
    // And its own words for the platform's terms (stage 78 step 10, ADR 1400), its own to change.
    expect(text).toContain("glossary: {");
    expect(text).toContain('"customer": {');
    expect(text).toContain('"one": "member"');
    expect(copied.output).toContain("Its own words are copied too: gym, member, coach.");
    // And Build off, as the gym has it (ADR 1420).
    expect(text).toContain("build: false,");
    expect(copied.output).toContain(
      "Build stays off, as in the Gym product: build: false in product.ts.",
    );
  });

  it("tells a product.ts with no glossary what its screens say, and writes the words it gives", async () => {
    await publish("1.0.0");
    const dir = await created();
    const client = () => read(dir, "apps/web/src/client/customer.ts");
    const plain = await cos("client", "generate");
    expect(plain.code, plain.output).toBe(0);
    expect(plain.output).toContain("product.ts gives no glossary");
    expect(client()).not.toContain("setGlossary(");
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    const own = await cos("client", "generate");
    expect(own.code, own.output).toBe(0);
    expect(own.output).not.toContain("gives no glossary");
    expect(client()).toContain("setGlossary({");
    expect(client()).toContain('"one":"member"');
  });

  it("refuses a product the platform does not ship, and a product.ts with a menu already", async () => {
    await publish("1.0.0");
    const dir = await created();
    const before = read(dir, "product.ts");
    const unknown = await cos("product", "copy", "salon");
    expect(unknown.code).toBe(1);
    expect(unknown.output).toContain('The platform ships no product "salon"');
    expect(read(dir, "product.ts")).toBe(before);
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    const after = read(dir, "product.ts");
    const again = await cos("product", "copy", "crm");
    expect(again.code).toBe(1);
    expect(again.output).toContain("product.ts has a menu already");
    expect(read(dir, "product.ts")).toBe(after);
  });

  it("deploy pins the menu by hash as COS_PRODUCT_DEFINITION; the same menu, the same hash", async () => {
    await publish("1.0.0");
    await created();
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    const hash = pinned();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const definition = definitionOf(hash);
    expect(definition).toMatchObject({ id: "shop", label: "Shop" });
    expect(definition.menu.places[0]).toMatchObject({ key: "today", label: "Today" });
    expect(definition.packs).toContain("programs");
    // The copied gym's Build switch is pinned with the menu, for the host to read (ADR 1420).
    expect(definition.build).toBe(false);
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(pinned()).toBe(hash);
  });

  it("pins the product's own words, changed freely, and refuses a word for no term (ADR 1400)", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    // This business says "client" where the gym says "member".
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts")
        .replace('"one": "member"', '"one": "client"')
        .replace('"other": "members"', '"other": "clients"'),
    );
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(definitionOf(pinned()).glossary).toEqual({
      business: { one: "gym", other: "gyms" },
      customer: { one: "client", other: "clients" },
      staffmember: { one: "coach", other: "coaches" },
    });
    writeFileSync(
      join(dir, "product.ts"),
      // The word's own entry: the menu's roles have one of the same name.
      read(dir, "product.ts").replace(/"staffmember": \{(?=\s*"one")/, '"coach": {'),
    );
    world.cf.calls.length = 0;
    const refused = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain('"coach" is not a term');
    expect(refused.output).toContain("nothing was deployed");
    expect(world.cf.calls).toEqual([]);
  });

  it("refuses a menu naming a pack product.ts does not list, with no call to Cloudflare", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace('"list": "bookings.appointment"', '"list": "deals.deal"'),
    );
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code).toBe(1);
    expect(deployed.output).toContain("names pack deals, which product.ts does not list");
    expect(deployed.output).toContain("nothing was deployed");
    expect(world.cf.calls).toEqual([]);
  });

  it("accepts a menu holding the repository's own extension's list", async () => {
    await publish("1.0.0");
    const dir = await created();
    mkdirSync(join(dir, "extensions", "renewals"), { recursive: true });
    writeFileSync(
      join(dir, "extensions", "renewals", "index.ts"),
      `import { defineExtension } from "@composable-os/sdk";
export default defineExtension({
  id: "renewals",
  version: "1.0.0",
  contractVersion: 1,
  label: "Renewals",
  objects: {
    renewal: {
      label: "Renewal",
      plural: "Renewals",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
  },
});
`,
    );
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /packs: \[[^\]]*\],/,
        `packs: [],\n  menu: { places: [{ key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] }, { key: "renewals", label: "Renewals", icon: "repeat", holds: [{ list: "renewals.renewal" }] }], menus: { admin: ["today", "renewals"] } },`,
      ),
    );
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(definitionOf(pinned()).menu.places[1].holds).toEqual([{ list: "renewals.renewal" }]);
  });

  it("deploys a menu in its own order and words: Events before the Timetable for the admin", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    const text = read(dir, "product.ts");
    const admin = /"admin": \[([^\]]*)\]/.exec(text);
    expect(admin).not.toBeNull();
    const keys: string[] = JSON.parse(`[${admin?.[1]}]`);
    const reordered = keys.filter((k) => k !== "events");
    reordered.splice(reordered.indexOf("timetable"), 0, "events");
    writeFileSync(
      join(dir, "product.ts"),
      text
        .replace(admin?.[0] ?? "", `"admin": ${JSON.stringify(reordered)}`)
        .replace('"label": "Members"', '"label": "Clients"'),
    );
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    const definition = definitionOf(pinned());
    const order: string[] = definition.menu.menus.admin;
    expect(order.indexOf("events")).toBeLessThan(order.indexOf("timetable"));
  });

  it("a menu taken out of product.ts clears the pinned one", async () => {
    await publish("1.0.0");
    const dir = await created();
    const plain = read(dir, "product.ts");
    expect((await cos("product", "copy", "gym")).code).toBe(0);
    expect((await cos("deploy", "--skip-build", "--no-typecheck")).code).toBe(0);
    expect(pinned()).toMatch(/^[0-9a-f]{64}$/);
    writeFileSync(join(dir, "product.ts"), plain);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(pinned()).toBe("");
  });
});

/** product.ts with these packs on. */
function setPacks(dir: string, packs: string[]) {
  writeFileSync(
    join(dir, "product.ts"),
    read(dir, "product.ts").replace(/packs: \[[^\]]*\],/, `packs: ${JSON.stringify(packs)},`),
  );
}

/** product.ts with these environments. */
function setEnvironments(dir: string, environments: Record<string, unknown>) {
  writeFileSync(
    join(dir, "product.ts"),
    read(dir, "product.ts").replace(
      /(packs: \[[^\]]*\],)/,
      `$1\n  environments: ${JSON.stringify(environments)},`,
    ),
  );
}

const secretOf = (worker: string, name: string) => world.cf.scripts.get(worker)?.secrets.get(name);

describe("a pack role's client in the mobile app (ADR 0451)", () => {
  it("cos client generate writes only the role's operations; cos deploy names the app's redirect", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["ticketing"]);
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile", roles: ["ticketing.door"] },',
      ),
    );
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(0);
    const door = read(dir, "apps/mobile/src/client/roles/ticketing.door.ts");
    expect(door).toContain("createTicketingDoorClient");
    expect(door).toContain('"x.ticketing.checkIn"');
    expect(door).not.toContain('"person.list"');
    expect(door).not.toContain('"x.ticketing.salesSummary"');
    // The customer client is still the customer's only.
    expect(read(dir, "apps/mobile/src/client/customer.ts")).not.toContain("x.ticketing.checkIn");
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.liveBinding("shop-app", "NATIVE_REDIRECT_URIS")?.text).toBe(
      "http://127.0.0.1/cos-sign-in,shop://staff-sign-in",
    );
  });

  it("lists the command-line door on a host with no mobile app too (ADR 0457)", async () => {
    await publish("1.0.0");
    await created();
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.liveBinding("shop-app", "NATIVE_REDIRECT_URIS")?.text).toBe(
      "http://127.0.0.1/cos-sign-in",
    );
  });

  it("sets each environment's app redirect from its scheme", async () => {
    await publish("1.0.0");
    const dir = await created();
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile" },',
      ),
    );
    setEnvironments(dir, { staging: { mobile: { scheme: "shop-staging" } }, live: {} });
    expect((await cos("deploy", "--env", "staging", "--skip-build", "--no-typecheck")).code).toBe(
      0,
    );
    expect((await cos("deploy", "--env", "live", "--skip-build", "--no-typecheck")).code).toBe(0);
    expect(world.cf.liveBinding("shop-staging-app", "NATIVE_REDIRECT_URIS")?.text).toBe(
      "http://127.0.0.1/cos-sign-in,shop-staging://staff-sign-in",
    );
    expect(world.cf.liveBinding("shop-app", "NATIVE_REDIRECT_URIS")?.text).toBe(
      "http://127.0.0.1/cos-sign-in,shop://staff-sign-in",
    );
  });

  it("a role with grants gets the granted tools too, and nothing the grant does not open (stage 45 step 7)", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["programs", "bookings", "rostering"]);
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile", roles: ["rostering.team", { role: "bookings.staffmember", grants: ["rostering:roster"] }] },',
      ),
    );
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(0);
    const coach = read(dir, "apps/mobile/src/client/roles/bookings.staffmember.ts");
    expect(coach).toContain("createBookingsStaffmemberClient");
    expect(coach).toContain("With the grants rostering:roster");
    expect(coach).toContain('"x.bookings.roster"');
    expect(coach).toContain('"x.rostering.week"');
    expect(coach).toContain('"x.rostering.take"');
    expect(coach).not.toContain('"x.rostering.assign"');
    expect(coach).not.toContain('"x.rostering.periodTotals"');
    // One coach role (ADR 0990): Programs, in the product, adds its part's tools and reads.
    expect(coach).toContain('"x.programs.logAdd"');
    expect(coach).toContain('"programs.session"');
    expect(coach).not.toContain('"x.programs.programSave"');
    const team = read(dir, "apps/mobile/src/client/roles/rostering.team.ts");
    expect(team).toContain('"x.rostering.me"');
    expect(team).not.toContain('"x.bookings.roster"');
    // A grant the release does not have is refused by name.
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace("rostering:roster", "rostering:nothing"),
    );
    const refused = await cos("client", "generate");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("no grantable permission rostering:nothing");
  });

  it("mobile.owner writes the owner's client: only its listed operations (stage 60, ADR 0872)", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["bookings", "memberships", "rostering"]);
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile", owner: true },',
      ),
    );
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(0);
    expect(generated.output).toContain("roles/owner.ts");
    const owner = read(dir, "apps/mobile/src/client/roles/owner.ts");
    expect(owner).toContain("createOwnerClient");
    for (const name of ["approval.approve", "approval.list", "notification.list", "user.me"]) {
      expect(owner).toContain(`"${name}"`);
    }
    // No other staff operation, and no pack's: the host's Today names the packs' numbers.
    for (const name of ["record.list", "person.list", "approval.decide", "x.bookings.roster"]) {
      expect(owner).not.toContain(`"${name}"`);
    }
    // The customer client is unchanged by it.
    expect(read(dir, "apps/mobile/src/client/customer.ts")).not.toContain('"approval.list"');
  });

  it("refuses mobile.owner against a release older than the owner's client, saying to upgrade", async () => {
    await publish("1.0.0", (files) => {
      const roles = JSON.parse(files["contract/roles.json"] as string);
      delete roles.owner;
      files["contract/roles.json"] = JSON.stringify(roles);
    });
    const dir = await created();
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile", owner: true },',
      ),
    );
    const refused = await cos("client", "generate");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("no owner's client (mobile.owner)");
    expect(refused.output).toContain("Upgrade the platform version first");
    expect(existsSync(join(dir, "apps/mobile/src/client/roles/owner.ts"))).toBe(false);
  });

  it("refuses a role of a pack the product does not list", async () => {
    await publish("1.0.0");
    const dir = await created();
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile", roles: ["ticketing.door"] },',
      ),
    );
    const generated = await cos("client", "generate");
    expect(generated.code).toBe(1);
    expect(generated.output).toContain("a role of ticketing, which packs does not list");
  });
});

describe("environments (ADR 0450)", () => {
  it("staging and live deploy side by side, each its own host, and one never touches the other", async () => {
    await publish("1.0.0");
    const dir = await created();
    setEnvironments(dir, { staging: {}, live: {} });
    world.cf.calls.length = 0;
    // Each environment's own database: its connection string is set for the run that deploys it.
    const STAGING_URL = "postgres://shop:Staging-Pa55-not-real@staging-db.example.test/shop";
    const LIVE_URL = world.env.COS_DATABASE_URL as string;
    const deployTo = (env: "staging" | "live") => {
      world.env.COS_DATABASE_URL = env === "staging" ? STAGING_URL : LIVE_URL;
      return cos("deploy", "--env", env, "--skip-build", "--no-typecheck");
    };
    const refused = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("say which with --env (live, staging)");
    const unknown = await cos("deploy", "--env", "prod", "--skip-build", "--no-typecheck");
    expect(unknown.output).toContain("no environment prod. Its environments: live, staging");
    expect(world.cf.calls).toEqual([]);

    const staging = await deployTo("staging");
    expect(staging.code, staging.output).toBe(0);
    const live = await deployTo("live");
    expect(live.code, live.output).toBe(0);
    // Distinct Workers: live keeps the names a product without environments has.
    for (const worker of [
      "shop-staging-app",
      "shop-staging-runner",
      "shop-web-staging",
      "shop-app",
      "shop-runner",
      "shop-web",
    ]) {
      expect(world.cf.scripts.has(worker), worker).toBe(true);
    }
    // Distinct databases, each with its own deployment state, and distinct buckets.
    expect([...world.cf.hyperdrive.values()].map((d) => d.name).sort()).toEqual([
      "shop",
      "shop-staging",
    ]);
    // Each web app is bound to its own environment's host, and named to it for customer sign-in.
    expect(world.cf.liveBinding("shop-web-staging", "HOST")?.service).toBe("shop-staging-app");
    expect(world.cf.liveBinding("shop-web", "HOST")?.service).toBe("shop-app");
    expect(world.cf.liveBinding("shop-staging-app", "CUSTOMER_AUTH_URL")?.text).toBe(
      "https://shop-web-staging.acme.workers.dev",
    );
    expect(world.cf.liveBinding("shop-app", "CUSTOMER_AUTH_URL")?.text).toBe(
      "https://shop-web.acme.workers.dev",
    );
    // Its own secrets.
    for (const name of ["BETTER_AUTH_SECRET", "CUSTOMER_AUTH_SECRET"]) {
      expect(secretOf("shop-staging-app", name), name).toBeTruthy();
      expect(secretOf("shop-staging-app", name), name).not.toBe(secretOf("shop-app", name));
    }
    // Redeploying staging changes nothing of live's.
    const liveSecrets = new Map(world.cf.scripts.get("shop-app")?.secrets);
    const liveDb = [...world.cf.hyperdrive.entries()].find(
      ([, h]) => h.name === "shop",
    )?.[0] as string;
    world.cf.calls.length = 0;
    const again = await deployTo("staging");
    expect(again.code, again.output).toBe(0);
    expect(world.database(STAGING_URL).state).not.toEqual(world.database(LIVE_URL).state);
    expect(mutating().length).toBeGreaterThan(0);
    const touched = mutating().filter(
      (c) =>
        /\/(shop-app|shop-runner|shop-web|shop-gatekeeper-[^/]+)(\/|$)/.test(c.path) ||
        c.path.includes(liveDb),
    );
    expect(touched).toEqual([]);
    expect(new Map(world.cf.scripts.get("shop-app")?.secrets)).toEqual(liveSecrets);
  });

  it("with none declared, deploys as before, and --env is refused", async () => {
    await publish("1.0.0");
    await created();
    const refused = await cos("deploy", "--env", "staging", "--skip-build", "--no-typecheck");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("declares no environments");
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.scripts.has("shop-app")).toBe(true);
  });
});

describe("gatekeeper settings per environment (ADR 0452)", () => {
  const settings = {
    staging: {
      live: false,
      hostname: "admin.staging.shop.example",
      gatekeepers: {
        "email-send": {
          ALLOWED_SENDER_DOMAINS: "staging.shop.example",
          sendEmail: { allowedSenderAddresses: ["tickets@staging.shop.example"] },
        },
        payments: { PAYMENTS_FAKE_PROVIDER: true },
      },
    },
    live: {
      gatekeepers: {
        "email-send": { ALLOWED_SENDER_DOMAINS: "shop.example", INTERNAL_DOMAINS: "shop.example" },
        payments: { STRIPE_ACCOUNT: "acct_123" },
      },
    },
  };

  it("installs each environment's gatekeepers with its settings, and says which secrets a person sets", async () => {
    await publish("1.0.0", undefined, { clientGatekeepers: true });
    const dir = await created();
    setEnvironments(dir, settings);
    const staging = await cos("deploy", "--env", "staging", "--skip-build", "--no-typecheck");
    expect(staging.code, staging.output).toBe(0);
    expect(
      world.cf.liveBinding("shop-staging-gatekeeper-email-send", "ALLOWED_SENDER_DOMAINS")?.text,
    ).toBe("staging.shop.example");
    expect(world.cf.liveBinding("shop-staging-gatekeeper-email-send", "EMAIL")).toMatchObject({
      type: "send_email",
      allowed_sender_addresses: ["tickets@staging.shop.example"],
    });
    expect(
      world.cf.liveBinding("shop-staging-gatekeeper-payments", "PAYMENTS_FAKE_PROVIDER")?.text,
    ).toBe("true");
    // Derived, never typed: the webhook address on this environment's own host.
    expect(world.cf.liveBinding("shop-staging-gatekeeper-payments", "BASE_URL")?.text).toBe(
      "https://admin.staging.shop.example/gatekeeper/payments",
    );
    expect(staging.output).toContain(
      "npx wrangler secret put STRIPE_SECRET_KEY --name shop-staging-gatekeeper-payments",
    );

    const live = await cos("deploy", "--env", "live", "--skip-build", "--no-typecheck");
    expect(live.code, live.output).toBe(0);
    expect(world.cf.liveBinding("shop-gatekeeper-payments", "STRIPE_ACCOUNT")?.text).toBe(
      "acct_123",
    );
    expect(world.cf.liveBinding("shop-gatekeeper-payments", "PAYMENTS_FAKE_PROVIDER")?.text).toBe(
      "false",
    );
    expect(world.cf.liveBinding("shop-gatekeeper-email-send", "INTERNAL_DOMAINS")?.text).toBe(
      "shop.example",
    );
  });

  it("gives staging's fake payment provider a generated signing secret once, never printed, and live none (issue #217)", async () => {
    await publish("1.0.0", undefined, { clientGatekeepers: true });
    const dir = await created();
    setEnvironments(dir, settings);
    const first = await cos("deploy", "--env", "staging", "--skip-build", "--no-typecheck");
    expect(first.code, first.output).toBe(0);
    const worker = "shop-staging-gatekeeper-payments";
    const secret = secretOf(worker, "FAKE_WEBHOOK_SECRET") as string;
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(first.output).not.toContain(secret);
    // Named as set, never asked of a person.
    expect(first.output).toContain("FAKE_WEBHOOK_SECRET");
    expect(first.output).not.toContain("wrangler secret put FAKE_WEBHOOK_SECRET");
    // A secret is never also a plain var.
    expect(world.cf.liveBinding(worker, "FAKE_WEBHOOK_SECRET")?.type).not.toBe("plain_text");

    // A person's own secret and the other settings survive a redeploy, which keeps the secret.
    world.cf.scripts.get(worker)?.secrets.set("STRIPE_SECRET_KEY", "sk_test_by_hand");
    const again = await cos("deploy", "--env", "staging", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(secretOf(worker, "FAKE_WEBHOOK_SECRET")).toBe(secret);
    expect(secretOf(worker, "STRIPE_SECRET_KEY")).toBe("sk_test_by_hand");
    expect(again.output).not.toContain(secret);
    expect(again.output).not.toMatch(/setting secrets on [^\n]*payments[^\n]*FAKE_WEBHOOK_SECRET/);
    expect(world.cf.liveBinding(worker, "PAYMENTS_FAKE_PROVIDER")?.text).toBe("true");
    expect(
      world.cf.liveBinding("shop-staging-gatekeeper-email-send", "ALLOWED_SENDER_DOMAINS")?.text,
    ).toBe("staging.shop.example");

    // Live does not turn the fake on, so it gets no fake secret.
    const live = await cos("deploy", "--env", "live", "--skip-build", "--no-typecheck");
    expect(live.code, live.output).toBe(0);
    expect(secretOf("shop-gatekeeper-payments", "FAKE_WEBHOOK_SECRET")).toBeUndefined();
    expect(live.output).not.toContain(secret);
  });

  it("refuses, before any call, a secret in product.ts, a setting the gatekeeper does not take, and the fake provider on live", async () => {
    await publish("1.0.0", undefined, { clientGatekeepers: true });
    const dir = await created();
    const original = read(dir, "product.ts");
    const attempt = async (environments: Record<string, unknown>) => {
      writeFileSync(join(dir, "product.ts"), original);
      setEnvironments(dir, environments);
      world.cf.calls.length = 0;
      const out = await cos("deploy", "--env", "live", "--skip-build", "--no-typecheck");
      expect(out.code).toBe(1);
      expect(world.cf.calls).toEqual([]);
      return out.output;
    };
    expect(
      await attempt({ live: { gatekeepers: { payments: { STRIPE_SECRET_KEY: "x" } } } }),
    ).toContain("STRIPE_SECRET_KEY is a secret of payments: it never goes in product.ts");
    expect(
      await attempt({ live: { gatekeepers: { payments: { FAKE_WEBHOOK_SECRET: "x" } } } }),
    ).toContain("FAKE_WEBHOOK_SECRET is a secret of payments: it never goes in product.ts");
    expect(await attempt({ live: { gatekeepers: { payments: { COLOUR: "red" } } } })).toContain(
      "payments takes no setting COLOUR. It takes: PAYMENTS_FAKE_PROVIDER, STRIPE_ACCOUNT",
    );
    expect(
      await attempt({ live: { gatekeepers: { payments: { PAYMENTS_FAKE_PROVIDER: true } } } }),
    ).toContain("is live and turns on the fake payment provider");
    expect(await attempt({ live: { gatekeepers: { sms: {} } } })).toContain(
      "names the gatekeeper sms, which this release does not have",
    );
  });
});

describe("customer sign-in on the web app's hostname (ADR 0421, ADR 0450)", () => {
  it("sets CUSTOMER_AUTH_URL to the web app's origin and makes its secret once", async () => {
    await publish("1.0.0");
    await created();
    const first = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(first.code, first.output).toBe(0);
    expect(world.cf.liveBinding("shop-app", "CUSTOMER_AUTH_URL")?.text).toBe(
      "https://shop-web.acme.workers.dev",
    );
    const secret = secretOf("shop-app", "CUSTOMER_AUTH_SECRET") as string;
    const staff = secretOf("shop-app", "BETTER_AUTH_SECRET") as string;
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(secret).not.toBe(staff);
    expect(first.output).not.toContain(secret);
    // A redeploy changes neither secret (the staff one was made anew on every client deploy
    // before: it was looked for under the release's Worker name).
    const again = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(again.code, again.output).toBe(0);
    expect(secretOf("shop-app", "CUSTOMER_AUTH_SECRET")).toBe(secret);
    expect(secretOf("shop-app", "BETTER_AUTH_SECRET")).toBe(staff);
    expect(world.cf.liveBinding("shop-app", "CUSTOMER_AUTH_URL")?.text).toBe(
      "https://shop-web.acme.workers.dev",
    );
    // Rotating is asked for by name, and changes only the customer secret.
    const rotated = await cos(
      "deploy",
      "--skip-build",
      "--no-typecheck",
      "--rotate-customer-auth-secret",
    );
    expect(rotated.code, rotated.output).toBe(0);
    expect(secretOf("shop-app", "CUSTOMER_AUTH_SECRET")).not.toBe(secret);
    expect(secretOf("shop-app", "BETTER_AUTH_SECRET")).toBe(staff);
  });

  it("a product with no web app gets neither", async () => {
    await publish("1.0.0");
    const dir = await created();
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(/\n\s*web: \{[^\n]*\},/, ""),
    );
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.liveBinding("shop-app", "CUSTOMER_AUTH_URL")).toBeUndefined();
    expect(secretOf("shop-app", "CUSTOMER_AUTH_SECRET")).toBeUndefined();
  });
});

/** A web app whose code calls me.get, with a tsconfig that resolves the runtime from source. */
function compilingApp(dir: string) {
  writeFileSync(
    join(dir, "apps", "web", "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        allowImportingTsExtensions: true,
        skipLibCheck: true,
        lib: ["ES2023"],
        types: [],
        paths: { "@composable-os/client": [join(root, "packages", "client", "src", "index.ts")] },
      },
      include: ["src/account.ts"],
    }),
  );
  writeFileSync(
    join(dir, "apps", "web", "src", "account.ts"),
    'import { createCustomerClient } from "./client/customer.ts";\n' +
      'export const me = (fetch: Parameters<typeof createCustomerClient>[0]["fetch"]) =>\n' +
      '  createCustomerClient({ baseUrl: "https://host", ...(fetch ? { fetch } : {}) }).call("me.get", {});\n',
  );
}

describe("cos upgrade in a client repo (criterion 11)", () => {
  it("reports the type error a changed operation makes, and deploys nothing", async () => {
    await publish("1.0.0");
    // 1.1.0's me.get takes a required input.
    await publish("1.1.0", (files) => {
      const contract = JSON.parse(files["contract/customer.json"] as string);
      const me = contract.operations.find((op: { name: string }) => op.name === "me.get");
      me.input = {
        type: "object",
        properties: { include: { type: "string" } },
        required: ["include"],
      };
      files["contract/customer.json"] = JSON.stringify(contract);
    });
    const dir = await created();
    compilingApp(dir);
    world.cf.calls.length = 0;
    // The upgrade moves the packages; the type check waits for them to be installed.
    const moved = await cos("upgrade", "--version", "1.1.0");
    expect(moved.code, moved.output).toBe(0);
    expect(moved.output).toContain("The type check was skipped");
    installedAt(dir, "1.1.0");
    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code).toBe(1);
    expect(upgraded.output).toMatch(/apps\/web\/src\/account\.ts:3: .*include/);
    expect(upgraded.output).toContain("Nothing was deployed.");
    expect(world.cf.calls).toEqual([]);
    expect(read(dir, "product.ts")).toContain('version: "1.1.0"');
  });

  it("moves product.ts, regenerates the client and replaces skills when the apps compile", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["skills/start-client-app/SKILL.md"] = "# start-client-app, as of 1.1.0\n";
    });
    const dir = await created();
    compilingApp(dir);
    installedAt(dir, "1.1.0");
    const upgraded = await cos("upgrade");
    expect(upgraded.code, upgraded.output).toBe(0);
    expect(read(dir, "product.ts")).toContain('version: "1.1.0"');
    expect(read(dir, "skills/start-client-app/SKILL.md")).toContain("as of 1.1.0");
    expect(upgraded.output).toContain("the apps type-check against it. Nothing is deployed yet");
  });

  it("moves every @composable-os dependency, keeps what it cannot rewrite, and type-checks only once installed (issue #177)", async () => {
    await publish("1.0.0");
    await publish("1.1.0");
    const dir = await created();
    compilingApp(dir);
    // A range, and a local tarball cos must not rewrite.
    const web = JSON.parse(read(dir, "apps/web/package.json"));
    web.dependencies["@composable-os/client"] = "^1.0.0";
    web.dependencies["@composable-os/pack-ticketing"] = "file:../../tarballs/pack-ticketing.tgz";
    writeFileSync(join(dir, "apps/web/package.json"), `${JSON.stringify(web, null, 2)}\n`);
    installedAt(dir, "1.0.0");

    const upgraded = await cos("upgrade");
    expect(upgraded.code, upgraded.output).toBe(0);
    const after = JSON.parse(read(dir, "apps/web/package.json"));
    expect(after.dependencies["@composable-os/client"]).toBe("^1.1.0");
    expect(after.dependencies["@composable-os/pack-ticketing"]).toBe(
      "file:../../tarballs/pack-ticketing.tgz",
    );
    const rootPkg = JSON.parse(read(dir, "package.json"));
    for (const [name, spec] of Object.entries({
      ...rootPkg.dependencies,
      ...rootPkg.devDependencies,
    }) as [string, string][]) {
      if (name.startsWith("@composable-os/")) expect(spec, name).toBe("1.1.0");
    }
    expect(upgraded.output).toContain(
      "apps/web/package.json: @composable-os/client ^1.0.0 → ^1.1.0",
    );
    expect(upgraded.output).toContain(
      'apps/web/package.json: @composable-os/pack-ticketing "file:../../tarballs/pack-ticketing.tgz"',
    );
    // Installed at 1.0.0 still: the check is skipped and said so, never reported as a pass.
    expect(upgraded.output).toContain("@composable-os/client (1.0.0 installed)");
    expect(upgraded.output).toContain("pnpm install");
    expect(upgraded.output).toContain("not yet type-checked");
    expect(upgraded.output).not.toContain("the apps type-check against it");

    installedAt(dir, "1.1.0");
    const again = await cos("upgrade");
    expect(again.code, again.output).toBe(0);
    expect(again.output).toContain("Already on 1.1.0");
    expect(again.output).toContain("the apps type-check against it");
  });
});

/**
 * Stands in for an install: each @composable-os dependency's package.json, at `version`, and
 * (unless `others` is false) every other dependency the apps name, so they count as installed.
 */
function installedAt(dir: string, version: string, { others = true } = {}) {
  for (const app of [".", "apps/web", "apps/mobile"]) {
    const file = join(dir, app, "package.json");
    if (!existsSync(file)) continue;
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
      const platform = name.startsWith("@composable-os/");
      if (!platform && !others) continue;
      stubPackage(join(dir, app), name, platform ? version : "0.0.0");
    }
  }
}

/** A package's package.json in `<at>/node_modules/<name>`: enough for it to resolve. */
function stubPackage(at: string, name: string, version = "0.0.0") {
  const pkg = join(at, "node_modules", name);
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), JSON.stringify({ name, version }));
}

/**
 * An app of the repo's own at `mobile/` with its own npm install (package.json and
 * package-lock.json), named in product.ts, whose code has one type error.
 */
function ownInstallApp(dir: string) {
  const app = join(dir, "mobile");
  mkdirSync(join(app, "src"), { recursive: true });
  writeFileSync(
    join(app, "package.json"),
    JSON.stringify({ name: "shop-mobile", dependencies: { "cos-test-native-kit": "1.0.0" } }),
  );
  writeFileSync(join(app, "package-lock.json"), "{}");
  writeFileSync(
    join(app, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: { strict: true, noEmit: true, types: [], lib: ["ES2023"] },
      include: ["src"],
    }),
  );
  writeFileSync(join(app, "src", "index.ts"), 'export const count: number = "one";\n');
  writeFileSync(
    join(dir, "product.ts"),
    read(dir, "product.ts").replace(/(\n\s*web: \{[^\n]*\},)/, '$1\n  mobile: { dir: "mobile" },'),
  );
}

describe("cos deploy and cos upgrade when an app's packages are not installed (COS-23)", () => {
  it("stops on an app with its own install that hasn't run, with the command, no type errors and nothing deployed (example 1)", async () => {
    await publish("1.0.0");
    const dir = await created();
    installedAt(dir, "1.0.0");
    ownInstallApp(dir);
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build");
    expect(deployed.code, deployed.output).toBe(1);
    expect(deployed.output).toContain(
      "mobile: packages not installed. Run: cd mobile && npm install",
    );
    expect(deployed.output).not.toContain("mobile/src/index.ts");
    expect(deployed.output).not.toContain("type errors");
    expect(deployed.output).toContain("nothing was deployed");
    expect(mutating()).toEqual([]);
  });

  it("type-checks the app as today once it is installed (examples 2 and 9)", async () => {
    await publish("1.0.0");
    const dir = await created();
    installedAt(dir, "1.0.0");
    ownInstallApp(dir);
    stubPackage(join(dir, "mobile"), "cos-test-native-kit");
    const deployed = await cos("deploy", "--skip-build");
    expect(deployed.code, deployed.output).toBe(1);
    expect(deployed.output).not.toContain("packages not installed");
    expect(deployed.output).toMatch(/mobile\/src\/index\.ts:1: Type 'string' is not assignable/);
    expect(deployed.output).toContain("The apps have type errors: nothing was deployed.");
  });

  it("in the template's pnpm workspace, an app's hoisted and linked packages count as installed (example 4)", async () => {
    await publish("1.0.0");
    const dir = await created();
    compilingApp(dir);
    writeFileSync(join(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    // Linked into the app's node_modules, except react and react-dom, hoisted to the root's.
    const web = JSON.parse(read(dir, "apps/web/package.json"));
    for (const name of Object.keys({ ...web.dependencies, ...web.devDependencies })) {
      stubPackage(join(dir, name.startsWith("react") ? "." : "apps/web"), name);
    }
    const deployed = await cos("deploy", "--skip-build");
    expect(deployed.code, deployed.output).toBe(0);
    expect(deployed.output).not.toContain("packages not installed");
    expect(deployed.output).toContain("the apps' types");
  });

  it("before any install, gives each app its line, with the root's command, and type-checks neither (examples 5 and 7)", async () => {
    await publish("1.0.0");
    const dir = join(scratch(), "gym");
    expect((await runIn(world, "create", dir, "--with-mobile", "--version", "1.0.0")).code).toBe(0);
    cwd = dir;
    writeFileSync(join(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    const deployed = await cos("deploy", "--skip-build");
    expect(deployed.code, deployed.output).toBe(1);
    const lines = deployed.output.split("\n").filter((l) => l.includes("packages not installed"));
    expect(lines).toEqual([
      "apps/web: packages not installed. Run: pnpm install",
      "apps/mobile: packages not installed. Run: pnpm install",
    ]);
    expect(deployed.output).not.toContain("type errors");
    expect(deployed.output).not.toMatch(/apps\/(web|mobile)\/[^:\s]+\.tsx?:\d+/);
  });

  it("stops on the app that isn't installed and prints no type errors for the one that is (example 8)", async () => {
    await publish("1.0.0");
    const dir = await created();
    compilingApp(dir);
    // The web app is installed and has a type error; mobile/ is not installed.
    writeFileSync(join(dir, "apps/web/src/account.ts"), 'export const n: number = "x";\n');
    installedAt(dir, "1.0.0");
    ownInstallApp(dir);
    const deployed = await cos("deploy", "--skip-build");
    expect(deployed.code, deployed.output).toBe(1);
    expect(deployed.output).toContain(
      "mobile: packages not installed. Run: cd mobile && npm install",
    );
    expect(deployed.output).not.toContain("account.ts");
    expect(deployed.output).not.toContain("index.ts");
  });

  it("--no-typecheck skips the check along with the type check (example 11)", async () => {
    await publish("1.0.0");
    const dir = await created();
    ownInstallApp(dir);
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(deployed.output).not.toContain("packages not installed");
  });

  it("cos upgrade's type check gives the same lines in place of type errors (example 10)", async () => {
    await publish("1.0.0");
    await publish("1.1.0");
    const dir = await created();
    compilingApp(dir);
    writeFileSync(join(dir, "apps/web/src/account.ts"), 'export const n: number = "x";\n');
    // The platform packages are installed at 1.1.0 (so it is not skipped); the rest are not.
    installedAt(dir, "1.1.0", { others: false });
    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code, upgraded.output).toBe(1);
    expect(upgraded.output).toContain("apps/web: packages not installed. Run: pnpm install");
    expect(upgraded.output).not.toContain("account.ts");
    expect(upgraded.output).not.toContain("do not compile");
    expect(upgraded.output).not.toContain("the apps type-check against it");
    expect(upgraded.output).toContain("Nothing was deployed.");
  });
});

/** Publishes `version` again, replacing the release of that tag: a kit rebuilt at one version. */
async function republish(version: string, change: (files: Record<string, string>) => void) {
  const at = world.github.releases.findIndex((r) => r.tag === `v${version}`);
  if (at >= 0) world.github.releases.splice(at, 1);
  await publish(version, change);
}

describe("cos upgrade keeps the host modules current (ADR 0451, amended)", () => {
  const HOST = "apps/web/src/host.ts";
  const newer = (files: Record<string, string>) => {
    files["template/apps/web/src/host.ts"] =
      `${files["template/apps/web/src/host.ts"]}\n// A change in the newer template.\nexport const NEWER = true;\n`;
  };

  it("replaces a host module the company has not edited, and records it", async () => {
    await publish("1.0.0");
    await publish("1.1.0", newer);
    const dir = await created();
    const state = JSON.parse(read(dir, "composable-os.lock.json"));
    expect(Object.keys(state.hostModules).sort()).toEqual([
      HOST.replace("host.ts", "agreements.ts"),
      HOST,
    ]);
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(upgraded.output).toContain(`Host modules: ${HOST} replaced with 1.1.0's.`);
    expect(read(dir, HOST)).toContain("export const NEWER = true;");
    expect(JSON.parse(read(dir, "composable-os.lock.json")).hostModules[HOST].version).toBe(
      "1.1.0",
    );
  });

  it("leaves an edited one, and shows its diff against the new template with what to do", async () => {
    await publish("1.0.0");
    await publish("1.1.0", newer);
    const dir = await created();
    const edited = `${read(dir, HOST)}\n// The company's own change.\n`;
    writeFileSync(join(dir, HOST), edited);
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(read(dir, HOST)).toBe(edited);
    expect(upgraded.output).toContain(`${HOST}: edited here since cos wrote it. Not changed.`);
    expect(upgraded.output).toContain("+ export const NEWER = true;");
    expect(upgraded.output).toContain("- // The company's own change.");
    expect(upgraded.output).toContain(`Host modules left to merge by hand: ${HOST}`);
  });

  it("treats a module with no recorded hash (adopted before) as edited", async () => {
    await publish("1.0.0");
    await publish("1.1.0", newer);
    const dir = await created();
    rmSync(join(dir, "composable-os.lock.json"));
    const before = read(dir, HOST);
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(read(dir, HOST)).toBe(before);
    expect(upgraded.output).toContain(`${HOST}: no record of what cos wrote`);
    expect(upgraded.output).toContain("+ export const NEWER = true;");
  });

  it("lists every file a template host module imports beside it", () => {
    // A file host.ts imports that cos does not write leaves an adopted repo unable to compile
    // after cos upgrade (agreements.ts, 0.1.0-beta.13). The generated client is written apart.
    const templates = join(here, "..", "..", "..", "templates", "client", "apps");
    for (const [kind, files] of Object.entries(HOST_MODULES)) {
      for (const file of files) {
        const text = readFileSync(join(templates, kind, "src", file), "utf8");
        const beside = [...text.matchAll(/from "\.\/([^"]+)"/g)]
          .map((m) => m[1] as string)
          .filter((name) => name !== "client/customer.ts");
        for (const name of beside)
          expect(files, `${kind}/${file} imports ./${name}`).toContain(name);
      }
    }
  });

  it("adds a module the new template brings, in an adopted repo", async () => {
    await publish("1.0.0");
    const dir = join(scratch(), "movement");
    cpSync(join(here, "fixtures", "adopt"), dir, { recursive: true });
    cwd = dir;
    expect((await cos("init", "--web", ".", "--mobile", "mobile", "--yes")).code).toBe(0);
    const state = JSON.parse(read(dir, "composable-os.lock.json"));
    expect(Object.keys(state.hostModules).sort()).toEqual([
      "mobile/src/composable-os/host.ts",
      "mobile/src/composable-os/secure-random.ts",
      "mobile/src/composable-os/secure-store.ts",
      "src/composable-os/agreements.ts",
      "src/composable-os/host.ts",
    ]);
    // What an adopted repo gets compiles: the module beside the client, its import adjusted.
    expect(read(dir, "src/composable-os/agreements.ts")).toContain('from "./customer.ts"');
    rmSync(join(dir, "mobile", "src", "composable-os", "secure-random.ts"));
    await publish("1.1.0");
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(upgraded.output).toContain("mobile/src/composable-os/secure-random.ts (new)");
    // cos init writes product.ts with quoted keys; the upgrade moves it too (it could not before).
    expect(read(dir, "product.ts")).toContain('"version": "1.1.0"');
    expect(existsSync(join(dir, "mobile", "src", "composable-os", "secure-random.ts"))).toBe(true);
  });

  it("brings the media route to repos made before it, created and adopted (issue #181)", async () => {
    // The release before: the template's host.ts without its media route.
    const before = (files: Record<string, string>) => {
      const host = files["template/apps/web/src/host.ts"] ?? "";
      const at = host.indexOf("/** Where this site's pages ask for a picture");
      expect(at).toBeGreaterThan(0);
      files["template/apps/web/src/host.ts"] = host.slice(0, at);
    };
    await publish("1.0.0", before);
    await publish("1.1.0");
    const dir = await created();
    expect(read(dir, HOST)).not.toContain("export async function mediaRoute");
    const recorded = JSON.parse(read(dir, "composable-os.lock.json")).hostModules[HOST].sha256;
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(upgraded.output).toContain(`Host modules: ${HOST} replaced with 1.1.0's.`);
    expect(read(dir, HOST)).toContain("export async function mediaRoute");
    const after = JSON.parse(read(dir, "composable-os.lock.json")).hostModules[HOST];
    expect(after.version).toBe("1.1.0");
    expect(after.sha256).not.toBe(recorded);

    // An adopted site (its host module in src/composable-os/) is given it, and its hash recorded,
    // so its next upgrade can replace it the same way.
    const adopted = join(scratch(), "adopted-site");
    cpSync(join(here, "fixtures", "adopt"), adopted, { recursive: true });
    cwd = adopted;
    expect((await cos("init", "--web", ".", "--mobile", "mobile", "--yes")).code).toBe(0);
    const module = "src/composable-os/host.ts";
    expect(read(adopted, module)).toContain("export async function mediaRoute");
    expect(JSON.parse(read(adopted, "composable-os.lock.json")).hostModules[module].sha256).toMatch(
      /^[0-9a-f]{64}$/,
    );
  });

  it("compares by content: a kit rebuilt at the same version still shows what changed", async () => {
    await publish("1.0.0");
    const dir = await created();
    const added = await cos("add", "greeting");
    expect(added.code, added.output).toBe(0);
    await republish("1.0.0", (files) => {
      newer(files);
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="rebuilt">Hello, {name}</p>;\n}\n';
    });
    const upgraded = await cos("upgrade", "--no-typecheck");
    expect(upgraded.output).toContain("Already on 1.0.0. Checking the host modules");
    expect(upgraded.output).toContain(`Host modules: ${HOST} replaced with 1.0.0's.`);
    expect(read(dir, HOST)).toContain("export const NEWER = true;");
    const diff = await cos("diff", "greeting");
    expect(diff.output).toContain('+   return <p className="rebuilt">Hello, {name}</p>;');
    expect(diff.output).toContain("changed since it was copied (the release was rebuilt");
  });
});

describe("blocks (criterion 10)", () => {
  it("cos diff --accept reads releases from --bundle-dir, sends a GitHub token from the environment, and says so on a rate limit", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    await created();
    expect((await cos("add", "greeting")).code).toBe(0);
    expect((await cos("upgrade")).code).toBe(0);

    // Both releases, as a release build leaves them: their bundles and one SHA256SUMS.
    const bundles = join(scratch(), "bundles");
    mkdirSync(bundles, { recursive: true });
    const sums: string[] = [];
    for (const release of world.github.releases) {
      for (const [name, bytes] of release.assets) {
        if (name === "SHA256SUMS") sums.push(new TextDecoder().decode(bytes).trim());
        else if (name.endsWith(".tar.gz")) writeFileSync(join(bundles, name), bytes);
      }
    }
    writeFileSync(join(bundles, "SHA256SUMS"), `${sums.join("\n")}\n`);

    const token = "ghp_test_token_never_printed_0123456789";
    world.env.GH_TOKEN = token;
    world.githubCalls.length = 0;
    try {
      const accepted = await cos("diff", "greeting", "--accept", "--bundle-dir", bundles);
      expect(accepted.code, accepted.output).toBe(0);
      expect(accepted.output).toContain("Accepted: greeting is recorded as merged up to 1.1.0");
      expect(accepted.output).not.toContain(token);
      // Read from the folder: no release listing or download, only the attestation check, with
      // the token.
      expect(world.githubCalls.filter((c) => /\/releases(\/|$)/.test(c.path))).toEqual([]);
      const api = world.githubCalls.filter((c) => c.path.includes("/attestations/"));
      expect(api.length).toBeGreaterThan(0);
      for (const call of api) expect(call.authorization).toBe(`Bearer ${token}`);
    } finally {
      delete world.env.GH_TOKEN;
    }

    // A release the folder lacks is said, never quietly downloaded.
    rmSync(join(bundles, readdirSync(bundles).find((f) => f.includes("1.0.0")) as string));
    world.githubCalls.length = 0;
    const lacking = await cos("diff", "greeting", "--bundle-dir", bundles, "--version", "1.1.0");
    expect(lacking.code).toBe(0);
    const old = await cos("diff", "greeting", "--bundle-dir", bundles, "--version", "1.0.0");
    expect(old.code).toBe(1);
    expect(old.output).toContain("is not in --bundle-dir");
    expect(world.githubCalls.filter((c) => /\/releases(\/|$)/.test(c.path))).toEqual([]);

    // GitHub's rate limit, without a token: a message to act on.
    world.githubHook = () =>
      new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1893456000" },
      });
    try {
      const limited = await cos("diff", "greeting", "--bundle-dir", bundles);
      expect(limited.code).toBe(1);
      expect(limited.output).toContain("rate limit");
      expect(limited.output).toContain("GH_TOKEN or GITHUB_TOKEN");
    } finally {
      world.githubHook = undefined;
    }
  });

  it("cos diff --accept records changes applied by hand, so the next diff starts there (issue #177)", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    const dir = await created();
    expect((await cos("add", "greeting")).code).toBe(0);
    const file = join(dir, "apps", "web", "src", "blocks", "greeting", "greeting.tsx");
    // The client restyles its copy, then upgrades.
    const edited = readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>');
    writeFileSync(file, edited);
    expect((await cos("upgrade")).code).toBe(0);

    // Accepting against a version the repo is not on is refused, and records nothing.
    const refused = await cos("diff", "greeting", "--version", "1.0.0", "--accept");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("merged up to the version product.ts is on (1.1.0)");
    expect(JSON.parse(read(dir, "blocks.lock.json")).greeting.version).toBe("1.0.0");

    // The changes are merged by hand, then accepted: shown once more, then recorded.
    writeFileSync(file, edited.replace("Hello, {name}</p>", "Hello, {name}!</p>"));
    const accepted = await cos("diff", "greeting", "--accept");
    expect(accepted.code, accepted.output).toBe(0);
    expect(accepted.output).toContain('+   return <p className="greeting">Hello, {name}!</p>;');
    expect(accepted.output).toContain("Accepted: greeting is recorded as merged up to 1.1.0");
    const lock = JSON.parse(read(dir, "blocks.lock.json")).greeting;
    expect(lock.version).toBe("1.1.0");
    expect(lock.app).toBe("apps/web");
    // The file is the client's: never touched.
    expect(readFileSync(file, "utf8")).toContain('style={{ color: "teal" }}');
    // The next diff shows nothing new upstream, only that the copy is edited here.
    const after = await cos("diff", "greeting");
    expect(after.output).toContain("No upstream change");
    expect(after.output).not.toContain('className="greeting"');
  });

  it("cos add copies from the matching release; cos diff shows upstream changes and keeps edits", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    const dir = await created();
    const added = await cos("add", "greeting");
    expect(added.code, added.output).toBe(0);
    const file = join(dir, "apps", "web", "src", "blocks", "greeting", "greeting.tsx");
    expect(readFileSync(file, "utf8")).toContain("<p>Hello, {name}</p>");
    const lock = JSON.parse(read(dir, "blocks.lock.json"));
    expect(lock.greeting).toMatchObject({ version: "1.0.0", app: "apps/web" });

    // The client restyles its copy.
    const edited = readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>');
    writeFileSync(file, edited);
    const diff = await cos("diff", "greeting", "--version", "1.1.0");
    expect(diff.code, diff.output).toBe(0);
    expect(diff.output).toContain("greeting.tsx: edited here since it was copied");
    expect(diff.output).toContain('+   return <p className="greeting">Hello, {name}!</p>;');
    expect(diff.output).toContain("-   return <p>Hello, {name}</p>;");
    expect(readFileSync(file, "utf8")).toBe(edited);
    expect((await cos("diff", "greeting")).output).toContain("No upstream change");
  });

  it("cos add of a copied block leaves it, and --replace takes the release's copy, naming the edits it drops", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    const dir = await created();
    expect((await cos("add", "greeting")).code).toBe(0);
    const file = join(dir, "apps", "web", "src", "blocks", "greeting", "greeting.tsx");
    writeFileSync(file, readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>'));
    expect((await cos("upgrade", "--no-typecheck")).code).toBe(0);
    // Without --replace the copy is the client's: nothing changes, and the way to replace it is said.
    const again = await cos("add", "greeting");
    expect(again.code, again.output).toBe(0);
    expect(again.output).toContain("cos add greeting --replace");
    expect(readFileSync(file, "utf8")).toContain("teal");
    // With it and an edited copy, nothing changes without --yes: the edits are named, exit 1.
    const lockBefore = read(dir, "blocks.lock.json");
    const asked = await cos("add", "greeting", "--replace");
    expect(asked.code, asked.output).toBe(1);
    expect(asked.output).toContain("has edits in greeting.tsx");
    expect(asked.output).toContain("cos add greeting --replace --yes");
    expect(readFileSync(file, "utf8")).toContain("teal");
    expect(read(dir, "blocks.lock.json")).toBe(lockBefore);
    // With --yes, the release's file replaces the copy and the lock records this release.
    const replaced = await cos("add", "greeting", "--replace", "--yes");
    expect(replaced.code, replaced.output).toBe(0);
    expect(replaced.output).toContain("Your edits to greeting.tsx were deleted");
    expect(replaced.output).not.toContain("git still has");
    expect(readFileSync(file, "utf8")).toContain('className="greeting"');
    expect(JSON.parse(read(dir, "blocks.lock.json")).greeting).toMatchObject({ version: "1.1.0" });
    expect((await cos("diff", "greeting")).output).toContain("No upstream change");
    // Replacing a copy with no edits needs no --yes and names none; a file deleted here is back.
    rmSync(file);
    const plain = await cos("add", "greeting", "--replace");
    expect(plain.code, plain.output).toBe(0);
    expect(plain.output).not.toContain("Your edits");
    expect(plain.output).toContain("greeting.tsx, deleted here, is back");
    expect(existsSync(file)).toBe(true);
  });

  it("cos add --replace refuses before it deletes anything: the release has no such block, or a new file lands on the client's own", async () => {
    await publish("1.0.0");
    // 1.1.0 adds styles.ts to the block; 1.2.0 has no greeting block at all.
    await publish("1.1.0", (files) => {
      const manifest = JSON.parse(files["blocks/greeting/block.json"] as string);
      manifest.files = [...manifest.files, "styles.ts"];
      files["blocks/greeting/block.json"] = JSON.stringify(manifest);
      files["blocks/greeting/styles.ts"] = "export const tone = 'teal';\n";
    });
    await publish("1.2.0", (files) => {
      for (const path of Object.keys(files)) {
        if (path.startsWith("blocks/greeting/")) delete files[path];
      }
    });
    const dir = await created();
    expect((await cos("add", "greeting")).code).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks", "greeting");
    const file = join(blocks, "greeting.tsx");
    writeFileSync(file, readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>'));
    const edited = readFileSync(file, "utf8");
    // The client's own styles.ts beside the copy: the 1.1.0 copy would land on it.
    writeFileSync(join(blocks, "styles.ts"), "export const mine = 1;\n");
    expect((await cos("upgrade", "--version", "1.1.0", "--no-typecheck")).code).toBe(0);
    const lock = read(dir, "blocks.lock.json");
    const collides = await cos("add", "greeting", "--replace", "--yes");
    expect(collides.code, collides.output).toBe(1);
    expect(collides.output).toContain("styles.ts exists and is not a copied block");
    expect(readFileSync(file, "utf8")).toBe(edited);
    expect(readFileSync(join(blocks, "styles.ts"), "utf8")).toBe("export const mine = 1;\n");
    expect(read(dir, "blocks.lock.json")).toBe(lock);
    // A release without the block: refused, the copy and the lock as they were.
    expect((await cos("upgrade", "--version", "1.2.0", "--no-typecheck")).code).toBe(0);
    const lockNow = read(dir, "blocks.lock.json");
    const gone = await cos("add", "greeting", "--replace", "--yes");
    expect(gone.code, gone.output).toBe(1);
    expect(readFileSync(file, "utf8")).toBe(edited);
    expect(read(dir, "blocks.lock.json")).toBe(lockNow);
  });

  it("a site adopted in place (its web app at the repo root) adds, diffs, replaces and wires My account", async () => {
    await publish("1.0.0");
    const dir = join(scratch(), "adopted-blocks");
    cpSync(join(here, "fixtures", "adopt"), dir, { recursive: true });
    cwd = dir;
    expect((await cos("init", "--web", ".", "--mobile", "mobile", "--yes")).code).toBe(0);
    expect((await cos("add", "greeting")).code).toBe(0);
    expect(JSON.parse(read(dir, "blocks.lock.json")).greeting).toMatchObject({ app: "." });
    const file = join(dir, "src", "blocks", "greeting", "greeting.tsx");
    writeFileSync(file, readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>'));
    const diff = await cos("diff", "greeting");
    expect(diff.code, diff.output).toBe(0);
    expect(diff.output).toContain("greeting.tsx: edited here since it was copied");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    expect((await cos("upgrade", "--no-typecheck")).code).toBe(0);
    const replaced = await cos("add", "greeting", "--replace", "--yes");
    expect(replaced.code, replaced.output).toBe(0);
    expect(readFileSync(file, "utf8")).toContain('className="greeting"');
    // My account at the root: the sections file is written there, and another add still works.
    setPacks(dir, ["bookings"]);
    const account = await cos("add", "web-account");
    expect(account.code, account.output).toBe(0);
    expect(existsSync(join(dir, "src", "blocks", "account-sections.gen.ts"))).toBe(true);
    const again = await cos("add", "greeting", "--replace");
    expect(again.code, again.output).toBe(0);
  });

  it("cos add --replace refuses a section block of My account in the way before it changes anything", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["blocks/greeting/greeting.tsx"] =
        'export function Greeting({ name }: { name: string }) {\n  return <p className="greeting">Hello, {name}!</p>;\n}\n';
    });
    const dir = await created();
    setPacks(dir, ["bookings"]);
    expect((await cos("add", "web-account")).code).toBe(0);
    expect((await cos("add", "greeting")).code).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks");
    const file = join(blocks, "greeting", "greeting.tsx");
    writeFileSync(file, readFileSync(file, "utf8").replace("<p>", '<p style={{ color: "teal" }}>'));
    const edited = readFileSync(file, "utf8");
    expect((await cos("upgrade", "--no-typecheck")).code).toBe(0);
    // Memberships now listed, and the client's own file where its section block would go.
    setPacks(dir, ["bookings", "memberships"]);
    mkdirSync(join(blocks, "memberships-mine"), { recursive: true });
    writeFileSync(join(blocks, "memberships-mine", "mine.tsx"), "export const mine = 1;\n");
    const lock = read(dir, "blocks.lock.json");
    const refused = await cos("add", "greeting", "--replace", "--yes");
    expect(refused.code, refused.output).toBe(1);
    expect(refused.output).toContain("memberships-mine/mine.tsx exists and is not a copied block");
    expect(readFileSync(file, "utf8")).toBe(edited);
    expect(read(dir, "blocks.lock.json")).toBe(lock);
  });

  it("a path in blocks.lock.json outside the block's folder is refused: --replace deletes nothing, cos diff reads nothing", async () => {
    await publish("1.0.0");
    const dir = await created();
    expect((await cos("add", "greeting")).code).toBe(0);
    const victim = join(dir, "victim.txt");
    writeFileSync(victim, "keep me\n");
    const lock = JSON.parse(read(dir, "blocks.lock.json"));
    lock.greeting.files["../../../../../victim.txt"] = "deadbeef";
    writeFileSync(join(dir, "blocks.lock.json"), JSON.stringify(lock));
    const replaced = await cos("add", "greeting", "--replace", "--yes");
    expect(replaced.code, replaced.output).toBe(1);
    expect(replaced.output).toContain("outside apps/web/src/blocks/greeting");
    expect(readFileSync(victim, "utf8")).toBe("keep me\n");
    expect(existsSync(join(dir, "apps", "web", "src", "blocks", "greeting", "greeting.tsx"))).toBe(
      true,
    );
    const diff = await cos("diff", "greeting");
    expect(diff.code, diff.output).toBe(1);
    expect(diff.output).toContain("outside apps/web/src/blocks/greeting");
    // An app folder outside the repo is refused the same way.
    const lock2 = JSON.parse(read(dir, "blocks.lock.json"));
    delete lock2.greeting.files["../../../../../victim.txt"];
    lock2.greeting.app = "../..";
    writeFileSync(join(dir, "blocks.lock.json"), JSON.stringify(lock2));
    const outside = await cos("add", "greeting", "--replace", "--yes");
    expect(outside.code, outside.output).toBe(1);
    expect(outside.output).toContain("outside this repo");
  });

  it("prints the release's version of a pack and the install command the app takes (Expo)", async () => {
    await publish("1.0.0");
    const dir = join(scratch(), "gym");
    expect((await runIn(world, "create", dir, "--with-mobile", "--version", "1.0.0")).code).toBe(0);
    cwd = dir;
    setPacks(dir, ["ticketing"]);
    const added = await cos("add", "ticketing-native-scanner");
    expect(added.code, added.output).toBe(0);
    expect(added.output).toContain(
      "cd apps/mobile && npx expo install @composable-os/pack-ticketing@1.0.0",
    );
    expect(added.output).not.toContain("@*");
  });

  it("copies the sign-in block with the base-layer blocks it depends on, and their MIT licence", async () => {
    await publish("1.0.0");
    const dir = await created();
    const added = await cos("add", "web-sign-in");
    expect(added.code, added.output).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks");
    for (const file of [
      "web-sign-in/sign-in-form.tsx",
      "ui-button/button.tsx",
      "ui-field/field.tsx",
      "ui-input/input.tsx",
      "ui-label/label.tsx",
      "ui-utils/utils.ts",
      "web-sign-in/LICENSE",
    ]) {
      expect(existsSync(join(blocks, file)), file).toBe(true);
    }
    expect(readFileSync(join(blocks, "web-sign-in", "LICENSE"), "utf8")).toContain("MIT License");
    expect(readFileSync(join(blocks, "ui-button", "button.tsx"), "utf8")).toContain(
      'from "../ui-utils/utils.ts"',
    );
    expect(added.output).toMatch(/pnpm add .*radix-ui@/);
    expect(Object.keys(JSON.parse(read(dir, "blocks.lock.json"))).sort()).toEqual([
      "ui-button",
      "ui-field",
      "ui-input",
      "ui-label",
      "ui-separator",
      "ui-utils",
      "web-sign-in",
    ]);
  });

  it("cos add web-account copies the packs' sections and writes the wiring; a pack added later adds its own (stage 48)", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["bookings", "memberships"]);
    const added = await cos("add", "web-account");
    expect(added.code, added.output).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks");
    // The shell and each listed pack's section. Not Programs': Bookings and Memberships are
    // general packs and bring no domain pack (stage 78, ADR 0980).
    for (const block of ["web-account", "bookings-timetable", "memberships-mine"]) {
      expect(existsSync(join(blocks, block, "LICENSE")), block).toBe(true);
    }
    expect(existsSync(join(blocks, "programs-progress"))).toBe(false);
    const wiring = () => readFileSync(join(blocks, "account-sections.gen.ts"), "utf8");
    expect(wiring()).toContain(
      'import { createBookingsHooks } from "@composable-os/pack-bookings/client";',
    );
    expect(wiring()).toContain('import { Timetable } from "./bookings-timetable/timetable.tsx";');
    expect(wiring()).toContain(
      'import { MyBookings } from "./bookings-timetable/my-bookings.tsx";',
    );
    expect(wiring()).toContain('import { MyMemberships } from "./memberships-mine/mine.tsx";');
    expect(wiring()).toContain('import type { WebSectionEntry } from "./web-account/account.tsx";');
    // In the host's order: My bookings 9, the timetable 10, Memberships 20.
    expect([...wiring().matchAll(/key: "([^"]+)"/g)].map((m) => m[1])).toEqual([
      "bookings.mine",
      "bookings.bookings",
      "bookings.oneToOnes",
      "bookings.rooms",
      "bookings.coaches",
      "memberships.memberships",
    ]);
    expect(wiring()).not.toContain("courses");
    expect(added.output).toContain("account-sections.gen.ts");
    const lock = JSON.parse(read(dir, "blocks.lock.json"));
    expect(Object.keys(lock)).toEqual(
      expect.arrayContaining(["web-account", "bookings-timetable", "memberships-mine"]),
    );

    // Courses and Programs added to product.ts: the next cos add copies their sections and writes
    // them in.
    setPacks(dir, ["bookings", "memberships", "courses", "programs"]);
    const again = await cos("add", "web-account");
    expect(again.code, again.output).toBe(0);
    expect(existsSync(join(blocks, "courses-my-courses", "my-courses.tsx"))).toBe(true);
    expect(existsSync(join(blocks, "programs-progress", "LICENSE"))).toBe(true);
    expect(wiring()).toContain('key: "programs.training"');
    expect(wiring()).toContain(
      'import { MyCoursesSection } from "./courses-my-courses/my-courses.tsx";',
    );
    expect(wiring()).toContain('key: "courses.courses"');

    // cos upgrade writes it again.
    writeFileSync(join(blocks, "account-sections.gen.ts"), "// stale\n");
    const upgraded = await cos("upgrade");
    expect(upgraded.output).toContain("My account's sections written again");
    expect(wiring()).toContain('key: "courses.courses"');
  });

  // Issue #577: the dropdown became a shared part (ui-select, ADR 0424 as amended 2026-11-30). An
  // app holding a block copied before that is told the block changed and what it now depends on,
  // and adding it says what to install. Its copies and its styles.css are never changed.
  it("cos upgrade over a block copied before the shared select names ui-select; cos add ui-select says what to install", async () => {
    await publish("1.0.0", (files) => {
      const block = JSON.parse(files["blocks/web-note-composer/block.json"] as string);
      block.dependsOn = block.dependsOn.filter((d: string) => d !== "ui-select");
      files["blocks/web-note-composer/block.json"] = JSON.stringify(block);
      files["blocks/web-note-composer/note-composer.tsx"] = "export const NoteComposer = null;\n";
      for (const path of Object.keys(files)) {
        if (path.startsWith("blocks/ui-select/")) delete files[path];
      }
    });
    await publish("1.1.0");
    const dir = await created();
    expect((await cos("add", "web-note-composer")).code).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks");
    expect(existsSync(join(blocks, "ui-select"))).toBe(false);

    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code, upgraded.output).toBe(0);
    expect(upgraded.output).toContain("Copied blocks that changed upstream in 1.1.0");
    expect(upgraded.output).toMatch(
      /web-note-composer: .*now depends on ui-select \(cos add ui-select\)/,
    );
    // The copy is the client's: untouched, and nothing copied for it.
    expect(readFileSync(join(blocks, "web-note-composer", "note-composer.tsx"), "utf8")).toBe(
      "export const NoteComposer = null;\n",
    );
    expect(existsSync(join(blocks, "ui-select"))).toBe(false);

    const added = await cos("add", "ui-select");
    expect(added.code, added.output).toBe(0);
    expect(readFileSync(join(blocks, "ui-select", "select.tsx"), "utf8")).toContain(
      'from "../ui-utils/utils.ts"',
    );
    // The select is drawn with lucide's icons, which no earlier base-layer block needed.
    expect(added.output).toMatch(/pnpm add .*lucide-react@/);
  });

  it("cos add of a base-layer part copies the parts it is built on (issue #577)", async () => {
    await publish("1.0.0");
    const dir = await created();
    const added = await cos("add", "ui-field");
    expect(added.code, added.output).toBe(0);
    expect((await cos("add", "ui-toggle-group")).code).toBe(0);
    // The field brings the button its link for an extra field is drawn with (ADR 1317).
    expect(Object.keys(JSON.parse(read(dir, "blocks.lock.json"))).sort()).toEqual([
      "ui-button",
      "ui-field",
      "ui-label",
      "ui-separator",
      "ui-toggle",
      "ui-toggle-group",
      "ui-utils",
    ]);
    expect(added.output).toMatch(/pnpm add .*class-variance-authority@/);
  });

  // The review of #467, F1: a section's declared export changed (Courses' `MyCourses` became
  // `MyCoursesSection`, and the block gained a dependency); an app holding the older copy must
  // still compile after cos upgrade, and be told which block is out of date.
  it("cos upgrade over an older copy of a section block leaves it unwired, names it, and lists what changed upstream", async () => {
    // 1.0.0: Courses' section is the older block, exporting only MyCourses, with no subscription
    // part to depend on.
    await publish("1.0.0", (files) => {
      const roles = JSON.parse(files["contract/roles.json"] as string);
      roles.portal.courses.sections.courses.web.export = "MyCourses";
      files["contract/roles.json"] = JSON.stringify(roles);
      files["blocks/courses-my-courses/my-courses.tsx"] = (
        files["blocks/courses-my-courses/my-courses.tsx"] as string
      ).replace("export function MyCoursesSection", "function MyCoursesSection");
      const block = JSON.parse(files["blocks/courses-my-courses/block.json"] as string);
      block.dependsOn = block.dependsOn.filter((d: string) => d !== "courses-subscription");
      files["blocks/courses-my-courses/block.json"] = JSON.stringify(block);
    });
    await publish("1.1.0");
    const dir = await created();
    setPacks(dir, ["courses"]);
    expect((await cos("add", "web-account")).code).toBe(0);
    const blocks = join(dir, "apps", "web", "src", "blocks");
    const wiring = () => readFileSync(join(blocks, "account-sections.gen.ts"), "utf8");
    expect(wiring()).toContain('import { MyCourses } from "./courses-my-courses/my-courses.tsx";');
    expect(existsSync(join(blocks, "courses-subscription"))).toBe(false);

    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code, upgraded.output).toBe(0);
    // Not wired to an export the copy lacks: the app still compiles.
    expect(wiring()).not.toContain("MyCoursesSection");
    expect(wiring()).not.toContain("courses-my-courses");
    expect(wiring()).not.toContain('key: "courses.courses"');
    expect(upgraded.output).toContain(
      `My account's "My courses" section is not wired: your copy of courses-my-courses (apps/web/src/blocks/courses-my-courses/my-courses.tsx) does not export MyCoursesSection`,
    );
    expect(upgraded.output).toContain("cos diff courses-my-courses shows what changed upstream");
    // Every copied block that changed upstream, with a dependency it now needs.
    expect(upgraded.output).toContain("Copied blocks that changed upstream in 1.1.0");
    expect(upgraded.output).toMatch(
      /courses-my-courses: block\.json changed|courses-my-courses: my-courses\.tsx changed/,
    );
    expect(upgraded.output).toContain(
      "now depends on courses-subscription (cos add courses-subscription)",
    );
    // The copy is the client's: untouched.
    expect(readFileSync(join(blocks, "courses-my-courses", "my-courses.tsx"), "utf8")).toContain(
      "\nfunction MyCoursesSection",
    );

    // Brought up to date by hand (here: the release's file, and its new dependency copied), the
    // section is wired again.
    const release = kit();
    writeFileSync(
      join(blocks, "courses-my-courses", "my-courses.tsx"),
      release["blocks/courses-my-courses/my-courses.tsx"] as string,
    );
    expect((await cos("diff", "courses-my-courses", "--accept")).code).toBe(0);
    const again = await cos("add", "courses-subscription");
    expect(again.code, again.output).toBe(0);
    expect(again.output).not.toContain("is not wired");
    expect(wiring()).toContain(
      'import { MyCoursesSection } from "./courses-my-courses/my-courses.tsx";',
    );
    const after = await cos("upgrade");
    expect(after.output).not.toContain("courses-my-courses:");
  });

  it("lists the release's blocks with their skin, pack and dependencies", async () => {
    await publish("1.0.0");
    await created();
    const listed = await cos("add");
    expect(listed.code).toBe(0);
    expect(listed.output).toMatch(/web-sign-in\s+web; base; with ui-button, ui-input, ui-field/);
    expect(listed.output).toMatch(/native-base\s+native; base/);
  });

  it("cos client generate in a client repo writes each app's client again", async () => {
    await publish("1.0.0");
    const dir = await created();
    rmSync(join(dir, "apps", "web", "src", "client", "customer.ts"));
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(0);
    expect(read(dir, "apps/web/src/client/customer.ts")).toContain('"me.get"');
  });

  it("copies Content's rich text with the Courses player, which a text lesson needs", async () => {
    await publish("1.0.0");
    const dir = await created();
    // Only Courses listed: the block calls no operation, so it comes without Content (ADR 0708).
    setPacks(dir, ["courses"]);
    writeFileSync(
      join(dir, "product.ts"),
      read(dir, "product.ts").replace(
        /(\n\s*web: \{[^\n]*\},)/,
        '$1\n  mobile: { dir: "apps/mobile" },',
      ),
    );
    const web = await cos("add", "courses-player");
    expect(web.code, web.output).toBe(0);
    const native = await cos("add", "courses-native-player");
    expect(native.code, native.output).toBe(0);
    expect(existsSync(join(dir, "apps/web/src/blocks/content-rich-text/rich-text.tsx"))).toBe(true);
    expect(
      existsSync(join(dir, "apps/mobile/src/blocks/content-native-rich-text/rich-text-view.tsx")),
    ).toBe(true);
    expect(web.output).toMatch(/@composable-os\/pack-content@1\.0\.0/);
    expect(Object.keys(JSON.parse(read(dir, "blocks.lock.json"))).sort()).toEqual([
      "content-native-rich-text",
      "content-rich-text",
      "courses-native-player",
      "courses-player",
      "native-base",
      "ui-button",
      "ui-field",
      "ui-label",
      "ui-page-skeleton",
      "ui-separator",
      "ui-skeleton",
      "ui-utils",
    ]);
  });

  it("copies Content's rich text with Knowledge's blocks, though Content is not listed (ADR 0708)", async () => {
    await publish("1.0.0");
    const dir = await created();
    // Knowledge requires no other pack: the renderer it draws with calls no operation.
    setPacks(dir, ["knowledge"]);
    const added = await cos("add", "knowledge-help-page");
    expect(added.code, added.output).toBe(0);
    expect(existsSync(join(dir, "apps/web/src/blocks/content-rich-text/rich-text.tsx"))).toBe(true);
    expect(existsSync(join(dir, "apps/web/src/blocks/knowledge-help-page/help-page.tsx"))).toBe(
      true,
    );
    expect(added.output).toMatch(/@composable-os\/pack-content@1\.0\.0/);
    // Content's own blocks, asked for by name or calling the host, still need Content listed.
    const post = await cos("add", "content-post");
    expect(post.code).toBe(1);
    expect(post.output).toContain("the content pack, which product.ts does not list");
    // The renderer, deleted, is added back by name, as `cos upgrade` says to add a new
    // dependency: a copied block depends on it and it calls no operation.
    rmSync(join(dir, "apps/web/src/blocks/content-rich-text"), { recursive: true });
    const lock = JSON.parse(read(dir, "blocks.lock.json")) as Record<string, unknown>;
    delete lock["content-rich-text"];
    writeFileSync(join(dir, "blocks.lock.json"), `${JSON.stringify(lock, null, 2)}\n`);
    const back = await cos("add", "content-rich-text");
    expect(back.code, back.output).toBe(0);
    expect(existsSync(join(dir, "apps/web/src/blocks/content-rich-text/rich-text.tsx"))).toBe(true);
  });

  it("refuses a block of a pack the product does not list", async () => {
    await publish("1.0.0", (files) => {
      files["blocks/deal-card/block.json"] = JSON.stringify({
        name: "deal-card",
        pack: "deals",
        skin: "web",
        operations: [],
        files: [],
        dependsOn: [],
      });
    });
    await created();
    const added = await cos("add", "deal-card");
    expect(added.code).toBe(1);
    expect(added.output).toContain("the deals pack, which product.ts does not list");
  });
});

describe("cos init in a repo shaped like the first client's (criterion 2)", () => {
  function fixture(): string {
    const dir = join(scratch(), "movement");
    cpSync(join(here, "fixtures", "adopt"), dir, { recursive: true });
    return dir;
  }
  const snapshot = (dir: string, paths: string[]) =>
    Object.fromEntries(paths.map((p) => [p, read(dir, p)]));
  const existing = [
    "package.json",
    "wrangler.jsonc",
    "AGENTS.md",
    "src/pages/index.astro",
    "src/lib/account.ts",
    "mobile/package.json",
    "mobile/app.json",
    "mobile/src/account.ts",
  ];

  function compiles(dir: string, files: string[]): string[] {
    const program = ts.createProgram(
      files.map((f) => join(dir, f)),
      {
        strict: true,
        noEmit: true,
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        allowImportingTsExtensions: true,
        skipLibCheck: true,
        lib: ["lib.es2023.d.ts"],
        types: [],
        paths: { "@composable-os/client": [join(root, "packages", "client", "src", "index.ts")] },
      },
    );
    return ts
      .getPreEmitDiagnostics(program)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  }

  it("adds its files, changes no existing file without showing the diff, then applies with --yes", async () => {
    await publish("1.0.0");
    const dir = fixture();
    const before = snapshot(dir, existing);
    expect(compiles(dir, ["src/lib/account.ts", "mobile/src/account.ts"]).join("\n")).toMatch(
      /composable-os\/customer/,
    );
    cwd = dir;
    const first = await cos("init", "--web", ".", "--mobile", "mobile");
    expect(first.code, first.output).toBe(0);
    // Nothing that existed changed: every change is shown instead.
    expect(snapshot(dir, existing)).toEqual(before);
    for (const path of ["package.json", "AGENTS.md", "mobile/package.json"]) {
      expect(first.output).toContain(`--- ${path}`);
    }
    // The site deploys itself: its top-level config gets no binding to a host that does not
    // exist yet. What to add, and when, is printed instead.
    expect(first.output).not.toContain("--- wrangler.jsonc");
    expect(first.output).toContain("Add it only after cos deploy has made that host");
    expect(first.output).toContain(
      '"services": [{ "binding": "HOST", "service": "movement-app", "entrypoint": "ClientApp" }]',
    );
    expect(first.output).toContain("Not changed.");
    // It keeps the site's own Worker and its own deploy, and says the site has data of its own.
    expect(read(dir, "product.ts")).toContain('"worker": "movement-site"');
    expect(read(dir, "product.ts")).toContain('"deploy": "own"');
    expect(first.output).toContain("data of its own (d1_databases)");
    // Only its own files are new.
    for (const path of [
      "product.ts",
      "skills/start-client-app/SKILL.md",
      "src/composable-os/customer.ts",
      "mobile/src/composable-os/customer.ts",
      "src/composable-os/host.ts",
      "mobile/src/composable-os/host.ts",
      "mobile/src/composable-os/secure-store.ts",
      "pnpm-workspace.yaml",
    ]) {
      expect(existsSync(join(dir, path)), path).toBe(true);
    }
    // Both apps' calls now compile against their typed client.
    expect(compiles(dir, ["src/lib/account.ts", "mobile/src/account.ts"])).toEqual([]);

    // Told to, it applies exactly the diffs it showed; the site keeps its own database.
    rmSync(join(dir, "product.ts"));
    const second = await cos("init", "--web", ".", "--mobile", "mobile", "--yes");
    expect(second.code, second.output).toBe(0);
    expect(read(dir, "wrangler.jsonc")).toBe(before["wrangler.jsonc"]);
    expect(read(dir, "AGENTS.md").startsWith(before["AGENTS.md"] as string)).toBe(true);
    expect(read(dir, "AGENTS.md")).toContain("Never open a database");
    // The site is the root package: it gains the client, and keeps everything it had.
    expect(JSON.parse(read(dir, "package.json")).dependencies).toEqual({
      ...JSON.parse(before["package.json"] as string).dependencies,
      "@composable-os/client": "1.0.0",
    });
    expect(JSON.parse(read(dir, "package.json")).devDependencies["@composable-os/cli"]).toBe(
      "1.0.0",
    );
    expect(JSON.parse(read(dir, "mobile/package.json")).dependencies["@composable-os/client"]).toBe(
      "1.0.0",
    );
    expect(read(dir, "src/pages/index.astro")).toBe(before["src/pages/index.astro"]);
  });

  it("cos deploy deploys the host and leaves the adopted site to its own deploy", async () => {
    await publish("1.0.0");
    const dir = fixture();
    cwd = dir;
    expect((await cos("init", "--web", ".", "--mobile", "mobile", "--yes")).code).toBe(0);
    const deployed = await cos("deploy", "--no-typecheck");
    expect(deployed.code, deployed.output).toBe(0);
    expect(world.cf.scripts.has("movement-app")).toBe(true);
    expect(world.cf.scripts.has("movement-site")).toBe(false);
    expect(deployed.output).toContain('deploys itself (web.deploy "own")');
    expect(deployed.output).toContain("HOST's target is movement-app, entrypoint ClientApp");
  });

  it("shows the tsconfig change an Expo app needs for the host module's .ts imports", async () => {
    await publish("1.0.0");
    const dir = fixture();
    writeFileSync(
      join(dir, "mobile", "tsconfig.json"),
      `${JSON.stringify({ extends: "expo/tsconfig.base", compilerOptions: { strict: true } }, null, 2)}\n`,
    );
    cwd = dir;
    const init = await cos("init", "--web", ".", "--mobile", "mobile");
    expect(init.code, init.output).toBe(0);
    expect(init.output).toContain("--- mobile/tsconfig.json");
    expect(init.output).toContain('+     "allowImportingTsExtensions": true,');
    expect(init.output).toContain('+     "noEmit": true');
    expect(read(dir, "mobile/tsconfig.json")).not.toContain("allowImportingTsExtensions");
    expect(existsSync(join(dir, "mobile", "src", "composable-os", "secure-random.ts"))).toBe(true);
  });

  it("--packs turns on packs the release carries and refuses one it does not", async () => {
    await publish("1.0.0");
    const dir = fixture();
    cwd = dir;
    const refused = await cos("init", "--web", ".", "--packs", "ticketing,tickets", "--yes");
    expect(refused.code).toBe(1);
    expect(refused.output).toContain("does not carry the pack tickets");
    expect(existsSync(join(dir, "product.ts"))).toBe(false);
    const done = await cos("init", "--web", ".", "--packs", "ticketing", "--yes");
    expect(done.code, done.output).toBe(0);
    expect(read(dir, "product.ts")).toContain('"packs": [\n    "ticketing"\n  ]');
  });

  it("with environments: the binding goes under the site's matching environment; the rest is printed, and each host deploys on its own", async () => {
    await publish("1.0.0");
    const dir = fixture();
    // The site has a staging environment of its own; its live deploy is the top level.
    writeFileSync(
      join(dir, "wrangler.jsonc"),
      read(dir, "wrangler.jsonc").replace(
        '"d1_databases"',
        '"env": {\n    "staging": {\n      "name": "movement-site-staging",\n      "d1_databases": [{ "binding": "DB", "database_name": "movement-staging" }]\n    }\n  },\n  "d1_databases"',
      ),
    );
    cwd = dir;
    const init = await cos("init", "--web", ".", "--envs", "staging,live", "--yes");
    expect(init.code, init.output).toBe(0);
    const config = read(dir, "wrangler.jsonc");
    // Under env.staging, to the staging host, shown as a diff and applied with --yes.
    expect(init.output).toContain("--- wrangler.jsonc");
    expect(config).toMatch(
      /"staging": \{\n\s+"services": \[\{ "binding": "HOST", "service": "movement-staging-app", "entrypoint": "ClientApp" \}\],\n\s+"name": "movement-site-staging"/,
    );
    // Nothing at the top level: live's binding is printed, to add once the live host exists.
    expect(config.match(/"services"/g)).toHaveLength(1);
    expect(init.output).toContain(
      'live: "services": [{ "binding": "HOST", "service": "movement-app", "entrypoint": "ClientApp" }]',
    );
    expect(read(dir, "product.ts")).toContain('"environments"');

    const staging = await cos("deploy", "--env", "staging", "--no-typecheck");
    expect(staging.code, staging.output).toBe(0);
    expect(world.cf.scripts.has("movement-staging-app")).toBe(true);
    expect(world.cf.scripts.has("movement-app")).toBe(false);
    expect(staging.output).toContain(
      '"env": { "staging": { "services": [{ "binding": "HOST", "service": "movement-staging-app", "entrypoint": "ClientApp" }] } }',
    );
    expect(world.cf.liveBinding("movement-staging-app", "CUSTOMER_AUTH_URL")?.text).toBe(
      "https://movement-site-staging.acme.workers.dev",
    );
    const live = await cos("deploy", "--env", "live", "--no-typecheck");
    expect(live.code, live.output).toBe(0);
    expect(world.cf.scripts.has("movement-app")).toBe(true);
    expect(live.output).toContain(
      '"services": [{ "binding": "HOST", "service": "movement-app", "entrypoint": "ClientApp" }]',
    );
  });

  it("the adopted apps call me.get, typed: the Worker over its binding, the Expo app over HTTPS", async () => {
    await publish("1.0.0");
    const dir = fixture();
    cwd = dir;
    expect((await cos("init", "--web", ".", "--mobile", "mobile", "--yes")).code).toBe(0);
    const { build } = await import("esbuild");
    const run = async (entry: string) => {
      const out = join(dir, `${entry.replace(/\W/g, "_")}.mjs`);
      await build({
        entryPoints: [join(dir, entry)],
        outfile: out,
        bundle: true,
        format: "esm",
        platform: "neutral",
        logLevel: "error",
        alias: { "@composable-os/client": join(root, "packages", "client", "src", "index.ts") },
      });
      return import(out);
    };
    const sent: { url: string; headers: Record<string, string> }[] = [];
    const host = {
      fetch: async (url: string, init?: { headers: Record<string, string> }) => {
        sent.push({ url, headers: init?.headers ?? {} });
        return new Response(JSON.stringify({ data: { displayName: "Ada Lovelace" } }), {
          status: 200,
        });
      },
    };
    const site = await run("src/lib/account.ts");
    // The browser's request: its cookies, Cloudflare's address for it, and a forged visitor.
    const browser = new Headers({
      cookie: "theme=dark; cos-customer.session_token=abc.sig",
      "cf-connecting-ip": "198.51.100.7",
      "cos-visitor-address": "192.0.2.1",
    });
    expect(await site.displayName(host, { headers: browser })).toBe("Ada Lovelace");
    // Only the customer's cookie and Cloudflare's address go to the host (ADR 0940).
    expect(sent[0]).toMatchObject({
      url: "https://host/api/v1/op/me.get",
      headers: {
        cookie: "cos-customer.session_token=abc.sig",
        "cos-visitor-address": "198.51.100.7",
      },
    });
    const mobile = await run("mobile/src/account.ts");
    expect(
      await mobile.displayName("https://admin.movement.example", "cos_at_token", host.fetch),
    ).toBe("Ada Lovelace");
    expect(sent[1]).toMatchObject({
      url: "https://admin.movement.example/api/v1/op/me.get",
      headers: { authorization: "Bearer cos_at_token" },
    });
  });
});

// COS-25: cos client generate, cos deploy and cos upgrade share one check of product.ts's packs
// against the release's packs.json, required packs included, before anything is written.
describe("product.ts's packs against the release (COS-25)", () => {
  /** Every file in the repo, by path, so a refused command is seen to write nothing. */
  const snapshot = (dir: string): Record<string, string> => {
    const files: Record<string, string> = {};
    const walk = (at: string) => {
      for (const entry of readdirSync(join(dir, at), { withFileTypes: true })) {
        if (entry.name === "node_modules") continue;
        const path = at ? `${at}/${entry.name}` : entry.name;
        if (entry.isDirectory()) walk(path);
        else files[path] = read(dir, path);
      }
    };
    walk("");
    return files;
  };
  /** The refusal, without its trailing "Nothing was …" sentence, which is each command's own. */
  const refusal = (output: string) =>
    (output.split("\n").find((line) => line.includes("does not carry")) ?? "").replace(
      / Nothing (was|is) \w+\.$| [Nn]othing changed\.$/,
      "",
    );

  it("generate refuses a misspelled pack, naming it and what the release carries, and writes nothing", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["bookings","deals"]\n';
    });
    const dir = await created();
    setPacks(dir, ["bookings", "bookigns"]);
    rmSync(join(dir, "apps", "web", "src", "client", "customer.ts"));
    const before = snapshot(dir);
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(1);
    expect(generated.output).toContain(
      "Demo 1.0.0 does not carry the pack bookigns that product.ts lists (it carries bookings, deals)",
    );
    expect(snapshot(dir)).toEqual(before);
  });

  it("generate refuses a pack added in a later release than the pin, naming it", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["deals"]\n';
    });
    await publish("1.1.0");
    const dir = await created();
    setPacks(dir, ["deals", "ticketing"]);
    const before = snapshot(dir);
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(1);
    expect(generated.output).toContain(
      "Demo 1.0.0 does not carry the pack ticketing that product.ts lists",
    );
    expect(snapshot(dir)).toEqual(before);
  });

  it("generate with every listed pack in the release writes the clients as before", async () => {
    await publish("1.0.0");
    const dir = await created();
    setPacks(dir, ["bookings", "ticketing"]);
    rmSync(join(dir, "apps", "web", "src", "client", "customer.ts"));
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(0);
    expect(generated.output).not.toContain("does not carry");
    expect(read(dir, "apps/web/src/client/customer.ts")).toContain('"me.get"');
  });

  it("generate refuses a listed pack whose required pack the release lacks, saying a listed pack requires it", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["content","programs"]\n';
    });
    const dir = await created();
    setPacks(dir, ["programs"]);
    const before = snapshot(dir);
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(1);
    expect(generated.output).toContain(
      "Demo 1.0.0 does not carry the pack bookings that a pack product.ts lists requires (it carries content, programs)",
    );
    expect(snapshot(dir)).toEqual(before);
  });

  it("generate refuses on a release whose kit has no packs.json: it carries none", async () => {
    await publish("1.0.0", (files) => {
      delete files["packs.json"];
    });
    const dir = await created();
    setPacks(dir, ["bookings"]);
    const before = snapshot(dir);
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(1);
    expect(generated.output).toContain(
      "does not carry the pack bookings that product.ts lists (it carries none)",
    );
    expect(snapshot(dir)).toEqual(before);
  });

  it("names every unknown pack in one message, in the plural", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["deals"]\n';
    });
    const dir = await created();
    setPacks(dir, ["deals", "bookigns", "tickts"]);
    const generated = await cos("client", "generate");
    expect(generated.code, generated.output).toBe(1);
    expect(generated.output).toContain(
      "does not carry the packs bookigns, tickts that product.ts lists (it carries deals): the platform needs them in a release first.",
    );
  });

  it("deploy and generate print the same refusal for the same product.ts and release", async () => {
    await publish("1.0.0", (files) => {
      files["packs.json"] = '["programs","content","deals"]\n';
    });
    const dir = await created();
    setPacks(dir, ["programs", "bookigns"]);
    world.cf.calls.length = 0;
    const deployed = await cos("deploy", "--skip-build", "--no-typecheck");
    const generated = await cos("client", "generate");
    expect(deployed.code, deployed.output).toBe(1);
    expect(generated.code, generated.output).toBe(1);
    expect(refusal(deployed.output)).toContain(
      "the pack bookigns that product.ts lists, or the pack bookings that a pack product.ts lists requires",
    );
    expect(refusal(generated.output)).toBe(refusal(deployed.output));
    expect(deployed.output).toContain("Nothing was deployed.");
    expect(world.cf.calls).toEqual([]);
  });

  it("upgrade to a version that lacks a listed pack is refused with the shared message, nothing changed", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["packs.json"] = '["deals"]\n';
    });
    const dir = await created();
    setPacks(dir, ["deals", "ticketing"]);
    const before = snapshot(dir);
    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code, upgraded.output).toBe(1);
    expect(upgraded.output).toContain(
      "Demo 1.1.0 does not carry the pack ticketing that product.ts lists (it carries deals)",
    );
    expect(read(dir, "product.ts")).toContain('version: "1.0.0"');
    expect(snapshot(dir)).toEqual(before);
  });

  it("upgrade to a version missing a listed pack's required pack is refused too", async () => {
    await publish("1.0.0");
    await publish("1.1.0", (files) => {
      files["packs.json"] = '["content","programs"]\n';
    });
    const dir = await created();
    setPacks(dir, ["programs"]);
    const before = snapshot(dir);
    const upgraded = await cos("upgrade", "--version", "1.1.0");
    expect(upgraded.code, upgraded.output).toBe(1);
    expect(upgraded.output).toContain(
      "Demo 1.1.0 does not carry the pack bookings that a pack product.ts lists requires",
    );
    expect(snapshot(dir)).toEqual(before);
  });
});
