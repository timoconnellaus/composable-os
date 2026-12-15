// A product repository's commands (stage 92 Part C, ADR 1180): `cos product check` against the
// pinned release's catalog.json and the repository's history, and `cos release build` and
// `cos product test` handing the platform's source this repository's host and catalogue.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { kitCatalog } from "@composable-os/products";
import { buildFixtureRelease, FIXTURE_PRODUCT } from "@composable-os/release/testing";
import { beforeAll, describe, expect, it } from "vitest";
import { Redactor } from "../src/io.ts";
import type { Deps } from "../src/main.ts";
import { type Exec, productTest, readPlatformPin, releaseBuild } from "../src/product-repo.ts";
import { runIn, startWorld, type World } from "./world.ts";

const PLATFORM = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const released = JSON.parse(readFileSync(join(PLATFORM, "products", "released.json"), "utf8"));

let catalogJson: string;
beforeAll(async () => {
  // What the release build writes as the kit's catalog.json (scripts/release/build-release.ts).
  const { carriedCatalog } = await import("../../../products/test/carried.ts");
  catalogJson = JSON.stringify(kitCatalog(await carriedCatalog()));
}, 120_000);

/** A product repository holding the platform's fixture product, imported by path. */
function productRepository(history: unknown = { fixture: released.fixture }): string {
  const root = mkdtempSync(join(tmpdir(), "s92-3-repo-"));
  mkdirSync(join(root, "products", "fixture", "scenarios"), { recursive: true });
  mkdirSync(join(root, "hosts", "shop"), { recursive: true });
  const fixture = join(PLATFORM, "products", "fixture");
  writeFileSync(
    join(root, "products", "catalogue.ts"),
    [
      `import { fixture as demo } from ${JSON.stringify(join(fixture, "demo", "index.ts"))};`,
      `import { fixture } from ${JSON.stringify(join(fixture, "product.ts"))};`,
      "export const products = { [fixture.id]: fixture };",
      "export const demos = { [fixture.id]: demo };",
    ].join("\n"),
  );
  writeFileSync(join(root, "products", "fixture", "scenarios", "a-day.test.ts"), "");
  writeFileSync(join(root, "products", "released.json"), JSON.stringify(history));
  writeFileSync(join(root, "hosts", "shop", "host.ts"), "export const host = {};\n");
  writeFileSync(
    join(root, "platform.json"),
    JSON.stringify({ version: "1.0.0", repository: "example/demo", release: FIXTURE_PRODUCT }),
  );
  return root;
}

async function worldWithKit(client: Record<string, string>): Promise<World> {
  const world = await startWorld();
  await world.github.publish(await buildFixtureRelease({ version: "1.0.0", client }));
  return world;
}

describe("cos product check", () => {
  it("checks every product against the pinned release's catalog.json and released.json", async () => {
    const world = await worldWithKit({ "catalog.json": catalogJson });
    try {
      const repo = productRepository();
      const { code, output } = await runIn(world, "product", "check", "--dir", repo);
      expect(code, output).toBe(0);
      expect(output).toContain("fixture: checked against platform 1.0.0's catalog.json");
    } finally {
      world.server.close();
    }
  }, 120_000);

  it("names each problem: a pack the history has and the product dropped without retiring it", async () => {
    const world = await worldWithKit({ "catalog.json": catalogJson });
    try {
      const history = {
        fixture: { ...released.fixture, packs: [...released.fixture.packs, "shop"] },
      };
      const { code, output } = await runIn(
        world,
        ...["product", "check", "--dir", productRepository(history)],
      );
      expect(code, output).toBe(1);
      expect(output).toContain(
        "fixture: packs.shop: pack shop left the product without being retired",
      );
    } finally {
      world.server.close();
    }
  }, 120_000);

  it("says a release with no catalog.json is too old, and a repository without platform.json is not one", async () => {
    const world = await worldWithKit({ "packs.json": "[]" });
    try {
      const repo = productRepository();
      const old = await runIn(world, "product", "check", "--dir", repo);
      expect(old.code).toBe(1);
      expect(old.output).toContain("older than stage 92 step 3");
      const bare = mkdtempSync(join(tmpdir(), "s92-3-bare-"));
      const none = await runIn(world, "product", "check", "--dir", bare);
      expect(none.code).toBe(1);
      expect(none.output).toContain("No platform.json here");
    } finally {
      world.server.close();
    }
  }, 120_000);
});

const deps = (): { deps: Deps; lines: string[] } => {
  const lines: string[] = [];
  return {
    lines,
    deps: {
      io: {
        interactive: false,
        out: (l) => lines.push(l),
        err: (l) => lines.push(l),
        ask: async () => {
          throw new Error("no prompts");
        },
      },
      redactor: new Redactor(),
      env: {},
      ghVerifier: null,
    },
  };
};

describe("cos release build and cos product test", () => {
  it("builds the repository's host with its catalogue twice, compares the sums and names the platform", async () => {
    const repo = productRepository();
    const calls: { args: string[]; env: Record<string, string> | undefined; cwd: string }[] = [];
    const exec: Exec = (_command, args, { cwd, env }) => {
      calls.push({ args, env, cwd });
      const out = args[args.indexOf("--out") + 1] as string;
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "SHA256SUMS"), "abc  composable-os-shop-2.0.0.tar.gz\n");
    };
    const { deps: d } = deps();
    const flags = {
      dir: repo,
      version: "2.0.0",
      "platform-source": PLATFORM,
      commit: "c0ffee",
      repository: "example/shop",
    };
    expect(await releaseBuild(flags, d, exec)).toBe(0);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.cwd).toBe(PLATFORM);
      expect(call.args.slice(0, 3)).toEqual([
        "scripts/release/build-release.ts",
        "--version",
        "2.0.0",
      ]);
      expect(call.args).toEqual(
        expect.arrayContaining(["--host", join(repo, "hosts", "shop", "host.ts")]),
      );
      expect(call.args).toEqual(expect.arrayContaining(["--platform-version", "1.0.0"]));
      expect(call.args).toEqual(expect.arrayContaining(["--commit", "c0ffee"]));
      expect(call.args).toEqual(expect.arrayContaining(["--repository", "example/shop"]));
      expect(call.env).toMatchObject({
        COS_PRODUCTS: join(repo, "products", "catalogue.ts"),
        COS_HOST: join(repo, "hosts", "shop", "host.ts"),
        TURBO_FORCE: "true",
      });
    }
    expect(existsSync(join(repo, "release-out", "SHA256SUMS"))).toBe(true);

    // Two builds that differ are not a release.
    let n = 0;
    const differs: Exec = (_c, args) => {
      const out = args[args.indexOf("--out") + 1] as string;
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "SHA256SUMS"), `${n++}  composable-os-shop-2.0.0.tar.gz\n`);
    };
    await expect(releaseBuild(flags, d, differs)).rejects.toThrow(/not reproducible/);
  });

  it("builds the host image once before the two builds, names it in both, and pushes only when asked (stage 70 step 2)", async () => {
    const repo = productRepository();
    const record = {
      registry: "ghcr.io",
      repository: "example/shop-host",
      digest: `sha256:${"a".repeat(64)}`,
      platforms: { "linux/arm64": `sha256:${"b".repeat(64)}` },
    };
    const run = async (extra: Record<string, string | boolean>) => {
      const calls: string[][] = [];
      // A fake registry: the image's build writes its record where it is asked to.
      const exec: Exec = (_command, args) => {
        calls.push(args);
        if (args[0] === "scripts/release/build-image.ts") {
          writeFileSync(args[args.indexOf("--record") + 1] as string, JSON.stringify(record));
          return;
        }
        const out = args[args.indexOf("--out") + 1] as string;
        mkdirSync(out, { recursive: true });
        writeFileSync(join(out, "SHA256SUMS"), "abc  composable-os-shop-2.0.0.tar.gz\n");
      };
      const { deps: d, lines } = deps();
      const flags = {
        dir: repo,
        version: "2.0.0",
        "platform-source": PLATFORM,
        commit: "c0ffee",
        image: "ghcr.io/example/shop-host",
        ...extra,
      };
      expect(await releaseBuild(flags, d, exec)).toBe(0);
      return { calls, lines };
    };
    const pushed = await run({ "push-image": true });
    expect(pushed.calls.map((c) => c[0])).toEqual([
      "scripts/release/build-image.ts",
      "scripts/release/build-release.ts",
      "scripts/release/build-release.ts",
    ]);
    const [imageCall, ...bundles] = pushed.calls as [string[], ...string[][]];
    expect(imageCall).toEqual(
      expect.arrayContaining(["--image", "ghcr.io/example/shop-host", "--push"]),
    );
    const file = imageCall[imageCall.indexOf("--record") + 1];
    for (const call of bundles)
      expect(call).toEqual(expect.arrayContaining(["--image-file", file]));
    expect(pushed.lines.join("\n")).toContain(`ghcr.io/example/shop-host@${record.digest}`);

    const local = await run({});
    expect(local.calls[0]).not.toContain("--push");
    expect(local.lines.join("\n")).toContain("(built, not pushed)");

    const { deps: d } = deps();
    await expect(
      releaseBuild(
        { dir: repo, version: "2.0.0", "platform-source": PLATFORM, "push-image": true },
        d,
        () => {},
      ),
    ).rejects.toThrow(/--push-image needs --image/);
  });

  it("runs the runner's products suite on the repository's products", async () => {
    const repo = productRepository();
    const calls: { args: string[]; env: Record<string, string> | undefined }[] = [];
    const { deps: d } = deps();
    const code = await productTest({ dir: repo, "platform-source": PLATFORM }, d, (_c, args, o) => {
      calls.push({ args, env: o.env });
    });
    expect(code).toBe(0);
    expect(calls).toEqual([
      {
        args: ["--filter", "@composable-os/runner", "test:products"],
        env: {
          COS_PRODUCTS: join(repo, "products", "catalogue.ts"),
          COS_HOST: join(repo, "hosts", "shop", "host.ts"),
          COS_PRODUCT_REPOSITORY: repo,
        },
      },
    ]);
  });

  it("reads platform.json: the platform's repository and its fixture host unless it says otherwise", () => {
    const root = mkdtempSync(join(tmpdir(), "s92-3-pin-"));
    writeFileSync(join(root, "platform.json"), JSON.stringify({ version: "0.2.0" }));
    expect(readPlatformPin(root)).toEqual({
      version: "0.2.0",
      repository: "timoconnellaus/composable-os",
      release: "fixture",
    });
    writeFileSync(join(root, "platform.json"), JSON.stringify({ version: "latest" }));
    expect(() => readPlatformPin(root)).toThrow(/x\.y\.z/);
  });
});
